import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { CreateAccessoryDto } from './dto/create-accessory.dto';
import { UpdateAccessoryDto } from './dto/update-accessory.dto';

@Injectable()
export class AccessoriesService {
  constructor(private readonly prisma: PrismaService) {}

  private async ensureActiveInvItem(invItemId: number) {
    const item = await this.prisma.invItem.findFirst({
      where: { itemId: invItemId, isActive: true },
      select: { itemId: true },
    });
    if (!item) {
      throw new BadRequestException(`Active inventory item ${invItemId} not found`);
    }
  }

  async create(dto: CreateAccessoryDto) {
    await this.ensureActiveInvItem(dto.invItemId);
    return this.prisma.accessory.create({
      data: {
        accessoryName: dto.accessoryName,
        invItemId: dto.invItemId,
        isActive: dto.isActive ?? true,
      },
    });
  }

  findAll() {
    return this.prisma.accessory.findMany({
      orderBy: { accessoryId: 'asc' },
      include: { invItem: { select: { itemId: true, sku: true, itemName: true } } },
    });
  }

  async findOne(accessoryId: number) {
    const row = await this.prisma.accessory.findUnique({ where: { accessoryId } });
    if (!row) throw new NotFoundException(`Accessory ${accessoryId} not found`);
    return row;
  }

  async update(accessoryId: number, dto: UpdateAccessoryDto) {
    await this.findOne(accessoryId);
    if (dto.invItemId != null) {
      await this.ensureActiveInvItem(dto.invItemId);
    }
    return this.prisma.accessory.update({ where: { accessoryId }, data: dto });
  }

  async remove(accessoryId: number) {
    const row = await this.prisma.accessory.findUnique({
      where: { accessoryId },
      select: {
        accessoryId: true,
        _count: {
          select: {
            operationsAsAccessory1: true,
            operationsAsAccessory2: true,
            operationsAsAccessory3: true,
          },
        },
      },
    });
    if (!row) throw new NotFoundException(`Accessory ${accessoryId} not found`);
    const refs =
      row._count.operationsAsAccessory1 +
      row._count.operationsAsAccessory2 +
      row._count.operationsAsAccessory3;
    if (refs > 0) {
      throw new BadRequestException(
        `Accessory ${accessoryId} cannot be deleted because it is referenced by sales operations`,
      );
    }
    return this.prisma.accessory.delete({ where: { accessoryId } });
  }
}
