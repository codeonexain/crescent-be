import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DesignationType, Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';

@Injectable()
export class OrgUtilityService {
  constructor(private readonly prisma: PrismaService) {}

  async assertTechnicianInZone(zoneId: number, technicianUserId: number) {
    const zone = await this.prisma.zone.findUnique({
      where: { zoneId },
      select: { zoneId: true, isActive: true },
    });
    if (!zone) {
      throw new NotFoundException(`Zone ${zoneId} not found`);
    }
    if (!zone.isActive) {
      throw new BadRequestException(`Zone ${zoneId} is not active`);
    }

    const link = await this.prisma.zoneEmployee.findFirst({
      where: {
        zoneId,
        employee: {
          userId: technicianUserId,
          designation: DesignationType.Technician,
          isActive: true,
        },
      },
    });
    if (!link) {
      throw new BadRequestException(
        'Assigned technician must be an active technician linked to the selected zone',
      );
    }
  }

  async findTechniciansByZone(zoneId: number) {
    const zone = await this.prisma.zone.findUnique({
      where: { zoneId },
      include: { office: { select: { officeId: true, officeName: true } } },
    });
    if (!zone) {
      throw new NotFoundException(`Zone ${zoneId} not found`);
    }

    const rows = await this.prisma.zoneEmployee.findMany({
      where: {
        zoneId,
        employee: {
          designation: DesignationType.Technician,
          isActive: true,
          userId: { not: null },
        },
      },
      include: {
        employee: {
          include: {
            user: { select: { userId: true, email: true } },
          },
        },
      },
      orderBy: { zoneEmployeeId: 'asc' },
    });

    return {
      zoneId: zone.zoneId,
      zoneName: zone.zoneName,
      officeId: zone.officeId,
      officeName: zone.office.officeName,
      technicians: rows.map((row) => ({
        zoneEmployeeId: row.zoneEmployeeId,
        employeeId: row.employee.employeeId,
        userId: row.employee.userId,
        emailId: row.employee.emailId ?? row.employee.user?.email ?? null,
        primaryMobileNo: row.employee.primaryMobileNo,
        cnic: row.employee.cnic,
        designation: row.employee.designation,
      })),
    };
  }

  async dropdowns(resources?: string, officeId?: number) {
    const set = new Set(
      (resources ?? '')
        .split(',')
        .map((x) => x.trim().toLowerCase())
        .filter(Boolean),
    );
    const includeAll = set.size === 0;
    const result: Record<string, unknown> = {};

    if (includeAll || set.has('offices')) {
      result.offices = await this.prisma.office.findMany({
        where: { isActive: true },
        select: {
          officeId: true,
          officeName: true,
          cityId: true,
          city: { select: { cityId: true, cityName: true } },
        },
        orderBy: { officeName: 'asc' },
      });
    }

    if (includeAll || set.has('zones')) {
      const zoneWhere: Prisma.ZoneWhereInput = { isActive: true };
      if (officeId != null) {
        zoneWhere.officeId = officeId;
      }
      result.zones = await this.prisma.zone.findMany({
        where: zoneWhere,
        select: { zoneId: true, zoneName: true, officeId: true },
        orderBy: [{ officeId: 'asc' }, { zoneName: 'asc' }],
      });
    }

    if (includeAll || set.has('cities')) {
      result.cities = await this.prisma.city.findMany({
        where: { isActive: true },
        select: { cityId: true, cityName: true },
        orderBy: { cityName: 'asc' },
      });
    }

    if (includeAll || set.has('vendors')) {
      result.vendors = await this.prisma.invVendor.findMany({
        where: { isActive: true },
        select: { vendorId: true, vendorName: true, cityId: true },
        orderBy: { vendorName: 'asc' },
      });
    }

    if (includeAll || set.has('products')) {
      result.products = await this.prisma.product.findMany({
        where: { isActive: true },
        select: { productId: true, productName: true },
        orderBy: { productName: 'asc' },
      });
    }

    if (includeAll || set.has('packages')) {
      result.packages = await this.prisma.package.findMany({
        where: { isActive: true },
        select: { packageId: true, packageName: true },
        orderBy: { packageName: 'asc' },
      });
    }

    if (includeAll || set.has('devices')) {
      result.devices = await this.prisma.device.findMany({
        where: { isActive: true },
        select: { deviceId: true, deviceName: true, invItemId: true },
        orderBy: { deviceName: 'asc' },
      });
    }

    if (includeAll || set.has('sims')) {
      result.sims = await this.prisma.sim.findMany({
        where: { isActive: true },
        select: { simId: true, simName: true, invItemId: true },
        orderBy: { simName: 'asc' },
      });
    }

    if (includeAll || set.has('accessories')) {
      result.accessories = await this.prisma.accessory.findMany({
        where: { isActive: true },
        select: { accessoryId: true, accessoryName: true, invItemId: true },
        orderBy: { accessoryName: 'asc' },
      });
    }

    if (includeAll || set.has('devicecombos') || set.has('device-combos')) {
      result.deviceCombos = await this.prisma.deviceCombo.findMany({
        where: { isActive: true },
        select: { deviceComboId: true, comboName: true },
        orderBy: { comboName: 'asc' },
      });
    }

    if (includeAll || set.has('banks')) {
      result.banks = await this.prisma.bank.findMany({
        where: { isActive: true },
        select: { bankId: true, bankName: true, bankCode: true },
        orderBy: { bankName: 'asc' },
      });
    }

    if (includeAll || set.has('bankaccounts') || set.has('bank-accounts')) {
      result.bankAccounts = await this.prisma.bankAccount.findMany({
        where: { isActive: true },
        select: { bankAccountId: true, bankId: true, accountNo: true, iban: true, branch: true },
        orderBy: { bankAccountId: 'asc' },
      });
    }

    if (includeAll || set.has('clientcategories') || set.has('client-categories')) {
      result.clientCategories = await this.prisma.clientCategory.findMany({
        where: { isActive: true },
        select: { categoryId: true, categoryName: true },
        orderBy: { categoryName: 'asc' },
      });
    }

    if (includeAll || set.has('employees')) {
      result.employees = await this.prisma.employee.findMany({
        where: { isActive: true },
        select: {
          employeeId: true,
          userId: true,
          emailId: true,
          primaryMobileNo: true,
          cnic: true,
          designation: true,
        },
        orderBy: { employeeId: 'asc' },
      });
    }

    if (includeAll || set.has('stores')) {
      const storeWhere: Prisma.InvStoreWhereInput = { isActive: true };
      if (officeId != null) {
        storeWhere.officeId = officeId;
      }
      result.stores = await this.prisma.invStore.findMany({
        where: storeWhere,
        select: { storeId: true, storeName: true, officeId: true, location: true },
        orderBy: { storeName: 'asc' },
      });
    }

    return result;
  }
}
