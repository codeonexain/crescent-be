import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import {
  CreateCategoryDto,
  CreateSubCategoryDto,
  CreateGroupDto,
  CreateStoreDto,
  CreateInventoryVendorDto,
  UpdateCategoryDto,
  UpdateSubCategoryDto,
  UpdateGroupDto,
  UpdateStoreDto,
  UpdateInventoryVendorDto,
} from './dto/inventory.dto';

@Injectable()
export class InventorySetupService {
  constructor(private readonly prisma: PrismaService) {}

  // setup - stores
  async createStore(dto: CreateStoreDto) {
    if (!dto.officeId) {
      throw new BadRequestException('officeId is required for every store');
    }
    const office = await this.prisma.office.findUnique({
      where: { officeId: dto.officeId },
      select: { officeId: true },
    });
    if (!office) throw new BadRequestException(`Office ${dto.officeId} not found`);
    return this.prisma.invStore.create({
      data: {
        storeName: dto.storeName,
        location: dto.location ?? dto.city,
        officeId: dto.officeId,
        isActive: dto.isActive ?? true,
      },
    });
  }
  listStores() {
    return this.prisma.invStore.findMany({
      orderBy: { storeId: 'asc' },
      include: { office: { select: { officeId: true, officeName: true } } },
    });
  }
  async getStore(storeId: number) {
    const row = await this.prisma.invStore.findUnique({ where: { storeId } });
    if (!row) throw new NotFoundException(`Store ${storeId} not found`);
    return row;
  }
  async updateStore(storeId: number, dto: UpdateStoreDto) {
    await this.getStore(storeId);
    if (!dto.officeId) {
      throw new BadRequestException('officeId is required for every store');
    }
    const office = await this.prisma.office.findUnique({
      where: { officeId: dto.officeId },
      select: { officeId: true },
    });
    if (!office) throw new BadRequestException(`Office ${dto.officeId} not found`);
    return this.prisma.invStore.update({
      where: { storeId },
      data: {
        storeName: dto.storeName,
        location: dto.location ?? dto.city,
        officeId: dto.officeId,
        isActive: dto.isActive ?? true,
      },
    });
  }
  async deleteStore(storeId: number) {
    await this.getStore(storeId);
    return this.prisma.invStore.delete({ where: { storeId } });
  }

  // setup - categories
  createCategory(dto: CreateCategoryDto) {
    return this.prisma.invCategory.create({
      data: { categoryName: dto.categoryName, isActive: dto.isActive ?? true },
    });
  }
  listCategories() {
    return this.prisma.invCategory.findMany({ orderBy: { categoryId: 'asc' } });
  }
  async getCategory(categoryId: number) {
    const row = await this.prisma.invCategory.findUnique({ where: { categoryId } });
    if (!row) throw new NotFoundException(`Category ${categoryId} not found`);
    return row;
  }
  async updateCategory(categoryId: number, dto: UpdateCategoryDto) {
    await this.getCategory(categoryId);
    return this.prisma.invCategory.update({ where: { categoryId }, data: dto });
  }
  async deleteCategory(categoryId: number) {
    await this.getCategory(categoryId);
    return this.prisma.invCategory.delete({ where: { categoryId } });
  }

  // setup - subcategories
  createSubCategory(dto: CreateSubCategoryDto) {
    return this.prisma.invSubCategory.create({
      data: {
        categoryId: dto.categoryId,
        subCategoryName: dto.subCategoryName,
        isActive: dto.isActive ?? true,
      },
    });
  }
  listSubCategories() {
    return this.prisma.invSubCategory.findMany({
      include: { category: true },
      orderBy: [{ categoryId: 'asc' }, { subCategoryName: 'asc' }],
    });
  }
  async getSubCategory(subCategoryId: number) {
    const row = await this.prisma.invSubCategory.findUnique({
      where: { subCategoryId },
      include: { category: true },
    });
    if (!row) throw new NotFoundException(`SubCategory ${subCategoryId} not found`);
    return row;
  }
  async updateSubCategory(subCategoryId: number, dto: UpdateSubCategoryDto) {
    await this.getSubCategory(subCategoryId);
    return this.prisma.invSubCategory.update({
      where: { subCategoryId },
      data: {
        categoryId: dto.categoryId,
        subCategoryName: dto.subCategoryName,
        isActive: dto.isActive ?? true,
      },
    });
  }
  async deleteSubCategory(subCategoryId: number) {
    await this.getSubCategory(subCategoryId);
    return this.prisma.invSubCategory.delete({ where: { subCategoryId } });
  }

  // setup - groups
  createGroup(dto: CreateGroupDto) {
    return this.prisma.invGroup.create({
      data: {
        groupName: dto.groupName,
        description: dto.description,
        isActive: dto.isActive ?? true,
      },
    });
  }
  listGroups() {
    return this.prisma.invGroup.findMany({ orderBy: { groupId: 'asc' } });
  }
  async getGroup(groupId: number) {
    const row = await this.prisma.invGroup.findUnique({ where: { groupId } });
    if (!row) throw new NotFoundException(`Group ${groupId} not found`);
    return row;
  }
  async updateGroup(groupId: number, dto: UpdateGroupDto) {
    await this.getGroup(groupId);
    return this.prisma.invGroup.update({ where: { groupId }, data: dto });
  }
  async deleteGroup(groupId: number) {
    await this.getGroup(groupId);
    return this.prisma.invGroup.delete({ where: { groupId } });
  }

  // setup - vendors
  createVendor(dto: CreateInventoryVendorDto) {
    return this.prisma.invVendor.create({
      data: {
        vendorName: dto.vendorName,
        cityId: dto.cityId,
        contactPerson: dto.contactPerson,
        phone: dto.phone,
        email: dto.email,
        address: dto.address,
        isActive: dto.isActive ?? true,
      },
      include: { city: { select: { cityId: true, cityName: true } } },
    });
  }
  listVendors() {
    return this.prisma.invVendor.findMany({
      orderBy: { vendorId: 'asc' },
      include: { city: { select: { cityId: true, cityName: true } } },
    });
  }
  async getVendor(vendorId: number) {
    const row = await this.prisma.invVendor.findUnique({ where: { vendorId } });
    if (!row) throw new NotFoundException(`Vendor ${vendorId} not found`);
    return row;
  }
  async updateVendor(vendorId: number, dto: UpdateInventoryVendorDto) {
    await this.getVendor(vendorId);
    return this.prisma.invVendor.update({ where: { vendorId }, data: dto });
  }
  async deleteVendor(vendorId: number) {
    await this.getVendor(vendorId);
    return this.prisma.invVendor.delete({ where: { vendorId } });
  }
}
