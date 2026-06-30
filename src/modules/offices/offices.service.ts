import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { CreateOfficeDto } from './dto/create-office.dto';
import { UpdateOfficeDto } from './dto/update-office.dto';

@Injectable()
export class OfficesService {
  constructor(private readonly prisma: PrismaService) {}

  private async resolveCityId(cityName?: string, cityId?: number) {
    if (cityId != null) return cityId;
    const trimmed = cityName?.trim();
    if (!trimmed) return undefined;

    const existing = await this.prisma.city.findFirst({
      where: { cityName: { equals: trimmed, mode: 'insensitive' } },
    });
    if (existing) return existing.cityId;

    const created = await this.prisma.city.create({
      data: { cityName: trimmed, isActive: true },
    });
    return created.cityId;
  }

  async create(dto: CreateOfficeDto) {
    const cityId = await this.resolveCityId(dto.cityName, dto.cityId);
    return this.prisma.office.create({
      data: {
        officeName: dto.officeName,
        cityId,
        isActive: dto.isActive ?? true,
      },
      include: {
        city: { select: { cityId: true, cityName: true } },
      },
    });
  }

  findAll() {
    return this.prisma.office.findMany({
      orderBy: { officeId: 'asc' },
      include: {
        city: { select: { cityId: true, cityName: true } },
        _count: { select: { zones: true, invStores: true } },
      },
    });
  }

  async findOne(officeId: number) {
    const row = await this.prisma.office.findUnique({
      where: { officeId },
      include: {
        city: { select: { cityId: true, cityName: true } },
        zones: { where: { isActive: true }, orderBy: { zoneName: 'asc' } },
        invStores: { where: { isActive: true }, orderBy: { storeName: 'asc' } },
      },
    });
    if (!row) throw new NotFoundException(`Office ${officeId} not found`);
    return row;
  }

  async update(officeId: number, dto: UpdateOfficeDto) {
    await this.findOne(officeId);
    const cityId =
      dto.cityName !== undefined || dto.cityId !== undefined
        ? await this.resolveCityId(dto.cityName, dto.cityId)
        : undefined;

    return this.prisma.office.update({
      where: { officeId },
      data: {
        ...(dto.officeName !== undefined ? { officeName: dto.officeName } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        ...(cityId !== undefined ? { cityId } : {}),
      },
      include: {
        city: { select: { cityId: true, cityName: true } },
      },
    });
  }

  async remove(officeId: number) {
    const office = await this.prisma.office.findUnique({
      where: { officeId },
      select: {
        officeId: true,
        _count: {
          select: {
            zones: true,
            invStores: true,
            invPurchaseRequests: true,
          },
        },
      },
    });
    if (!office) throw new NotFoundException(`Office ${officeId} not found`);

    const { zones, invStores, invPurchaseRequests } = office._count;
    if (zones > 0 || invStores > 0 || invPurchaseRequests > 0) {
      throw new BadRequestException(
        `Office ${officeId} cannot be deleted because it is referenced by zones, stores, or purchase requests`,
      );
    }

    return this.prisma.office.delete({ where: { officeId } });
  }
}
