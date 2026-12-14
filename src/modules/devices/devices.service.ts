import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { CreateDeviceDto } from './dto/create-device.dto';
import { UpdateDeviceDto } from './dto/update-device.dto';

@Injectable()
export class DevicesService {
  constructor(private readonly prisma: PrismaService) {}

  async ensureActiveInvItem(invItemId: number) {
    const item = await this.prisma.invItem.findFirst({
      where: { itemId: invItemId, isActive: true },
      select: { itemId: true },
    });
    if (!item) {
      throw new BadRequestException(`Active inventory item ${invItemId} not found`);
    }
  }

  async create(dto: CreateDeviceDto) {
    await this.ensureActiveInvItem(dto.invItemId);
    return this.prisma.device.create({
      data: {
        deviceName: dto.deviceName,
        imei: dto.imei,
        invItemId: dto.invItemId,
        isActive: dto.isActive ?? true,
      },
    });
  }

  findAll() {
    return this.prisma.device.findMany({
      orderBy: { deviceId: 'asc' },
      include: { invItem: { select: { itemId: true, sku: true, itemName: true } } },
    });
  }

  async findOne(deviceId: number) {
    const row = await this.prisma.device.findUnique({ where: { deviceId } });
    if (!row) throw new NotFoundException(`Device ${deviceId} not found`);
    return row;
  }

  async findByImei(imei: string) {
    const row = await this.prisma.device.findUnique({ where: { imei } });
    if (!row) throw new NotFoundException(`Device with IMEI ${imei} not found`);
    return row;
  }

  async update(deviceId: number, dto: UpdateDeviceDto) {
    await this.findOne(deviceId);
    if (dto.invItemId != null) {
      await this.ensureActiveInvItem(dto.invItemId);
    }
    return this.prisma.device.update({ where: { deviceId }, data: dto });
  }

  async remove(deviceId: number) {
    const row = await this.prisma.device.findUnique({
      where: { deviceId },
      select: {
        deviceId: true,
        _count: { select: { saleOperationsAssignments: true } },
      },
    });
    if (!row) throw new NotFoundException(`Device ${deviceId} not found`);
    if (row._count.saleOperationsAssignments > 0) {
      throw new BadRequestException(
        `Device ${deviceId} cannot be deleted because it is referenced by sales operations`,
      );
    }
    return this.prisma.device.delete({ where: { deviceId } });
  }
}
