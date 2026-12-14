import {
  Body,
  Controller,
  Delete,
  Get,
  GoneException,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiGoneResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { JWT_AUTH_BEARER } from '../../swagger/openapi-document.builder';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { OrgSetupGuard } from '../rbac/org-setup.guard';
import { CreateVendorDto } from './dto/create-vendor.dto';
import { UpdateVendorDto } from './dto/update-vendor.dto';
import { InventoryService } from '../inventory/inventory.service';

/**
 * @deprecated Org Vendor API. Prefer /api/v1/inventory-vendors (InvVendor).
 * Proxies to InvVendor for compatibility.
 */
@ApiTags('Vendors (deprecated — use inventory-vendors)')
@ApiBearerAuth(JWT_AUTH_BEARER)
@Controller('api/v1/vendors')
@UseGuards(JwtAuthGuard, OrgSetupGuard)
export class VendorsController {
  constructor(private readonly inventory: InventoryService) {}

  @Post()
  @ApiOperation({
    summary: '[Deprecated] Create vendor — proxies to InvVendor',
    deprecated: true,
  })
  @ApiBadRequestResponse()
  create(@Body() dto: CreateVendorDto) {
    return this.inventory.createVendor({
      vendorName: dto.vendorName,
      cityId: dto.cityId,
      address: dto.address,
      contactPerson: dto.contactPerson,
      phone: dto.primaryMobile,
      email: dto.emailId,
      isActive: true,
    });
  }

  @Get()
  @ApiOperation({
    summary: '[Deprecated] List vendors — proxies to InvVendor',
    deprecated: true,
  })
  @ApiQuery({ name: 'cityId', required: false, type: Number })
  async findAll(@Query('cityId') cityId?: string) {
    const rows = await this.inventory.listVendors();
    const id = cityId ? parseInt(cityId, 10) : undefined;
    if (!Number.isFinite(id as number)) return rows;
    return rows.filter((v) => v.cityId === id);
  }

  @Get(':id')
  @ApiOperation({ summary: '[Deprecated] Get vendor by id', deprecated: true })
  @ApiParam({ name: 'id', type: Number })
  @ApiNotFoundResponse()
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.inventory.getVendor(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: '[Deprecated] Update vendor', deprecated: true })
  @ApiParam({ name: 'id', type: Number })
  @ApiNotFoundResponse()
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateVendorDto) {
    return this.inventory.updateVendor(id, {
      vendorName: dto.vendorName,
      cityId: dto.cityId,
      address: dto.address,
      contactPerson: dto.contactPerson,
      phone: dto.primaryMobile,
      email: dto.emailId,
      isActive: dto.isActive,
    });
  }

  @Delete(':id')
  @ApiOperation({
    summary: '[Deprecated] Delete vendor — use inventory-vendors',
    deprecated: true,
  })
  @ApiParam({ name: 'id', type: Number })
  @ApiGoneResponse()
  remove(@Param('id', ParseIntPipe) _id: number) {
    throw new GoneException(
      'Org vendors are deprecated. Delete via DELETE /api/v1/inventory-vendors/:id',
    );
  }
}
