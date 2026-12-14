import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class InventoryIdParamDto {
  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  id: number;
}

export class CreateStoreDto {
  @ApiProperty({ example: 'Warehouse A' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  storeName: string;

  @ApiPropertyOptional({ example: 'Karachi' })
  @IsOptional()
  @IsString()
  @MaxLength(256)
  @Transform(({ value, obj }) => value ?? obj?.city, { toClassOnly: true })
  location?: string;

  @ApiPropertyOptional({ example: 'Karachi', description: 'Alias for location (use city going forward).' })
  @IsOptional()
  @IsString()
  @MaxLength(256)
  city?: string;

  @ApiProperty({ description: 'Office this store belongs to (required)' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  officeId: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateStoreDto extends CreateStoreDto {}

export class CreateCategoryDto {
  @ApiProperty({ example: 'Electronics' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  categoryName: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateCategoryDto extends CreateCategoryDto {}

export class CreateSubCategoryDto {
  @ApiProperty({ example: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  categoryId: number;

  @ApiProperty({ example: 'Laptops' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  subCategoryName: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateSubCategoryDto extends CreateSubCategoryDto {}

export class CreateGroupDto {
  @ApiProperty({ example: 'Laptops' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  groupName: string;

  @ApiPropertyOptional({ example: 'Portable computers group' })
  @IsOptional()
  @IsString()
  @MaxLength(256)
  description?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateGroupDto extends CreateGroupDto {}

export class CreateInventoryVendorDto {
  @ApiProperty({ example: 'ABC Supplies' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  vendorName: string;

  @ApiPropertyOptional({ description: 'City where this vendor operates (used to filter vendors by office city)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  cityId?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(128)
  contactPerson?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(64)
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(128)
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(256)
  address?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateInventoryVendorDto extends PartialType(CreateInventoryVendorDto) {}

export class CreateItemDto {
  @ApiProperty({ example: 'IMEI-860123456789013' })
  @IsString()
  @IsNotEmpty()
  @MinLength(3)
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9][A-Za-z0-9-_]{2,63}$/, {
    message: 'sku must use letters, numbers, dash, or underscore only',
  })
  // Backed by `sku` in DB; frontend can label this as SKU/IMEI Number.
  sku: string;

  @ApiProperty({ example: 'Motorbike Mini Tracker - Unit' })
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  @MaxLength(256)
  itemName: string;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  categoryId?: number;

  @ApiPropertyOptional({ example: 10, description: 'Sub category ID (Inventory subcategory).'})
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  subCategoryId?: number;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  groupId?: number;

  @ApiPropertyOptional({ example: 'PCS' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  @IsIn(['PCS', 'KG', 'G', 'LTR', 'ML', 'BOX', 'PKG', 'MTR', 'SQM', 'TON', 'DOZEN', 'EACH', 'pcs'])
  uom?: string;

  @ApiPropertyOptional({ example: 'SSN-PK-MT-0001 / SIDN-0001', description: 'SSN/SIDN identifier (optional).' })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  ssnSidn?: string;

  @ApiPropertyOptional({ example: '4G GPS tracker for motorcycles.' })
  @IsOptional()
  @IsString()
  @MaxLength(512)
  description?: string;

  @ApiPropertyOptional({ example: '2027-12-31', description: 'Item expiry date.' })
  @IsOptional()
  @IsDateString()
  expiryDate?: string;

  @ApiPropertyOptional({ example: 2800 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(999999999.99)
  amount?: number;

  @ApiPropertyOptional({ example: 504 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(999999999.99)
  taxAmount?: number;

  @ApiPropertyOptional({ example: 3304 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(999999999.99)
  totalAmount?: number;

  @ApiPropertyOptional({ default: 0, example: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(999999)
  reorderLevel?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateItemDto extends CreateItemDto {}

export class InventoryLineDto {
  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  itemId: number;

  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  qty: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(256)
  note?: string;
}

export class PurchaseOrderLineDto extends InventoryLineDto {
  @ApiPropertyOptional({ example: 12500, description: 'Editable unit price for this PO line.' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  unitPrice?: number;

  @ApiPropertyOptional({
    example: 25000,
    description: 'Editable line total (qty x unitPrice). Used to derive unitPrice when needed.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  totalPrice?: number;
}

export class CreatePurchaseRequestDto {
  @ApiPropertyOptional({ example: 1, description: 'Store receiving/requesting the inventory.' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  storeId?: number;

  @ApiPropertyOptional({ example: 2, description: 'Office that raised the purchase request.' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  officeId?: number;

  @ApiProperty({
    type: [InventoryLineDto],
    description: 'Multiple PR line items. Also accepts `items` as a backward-compatible alias.',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Transform(({ value, obj }) => value ?? obj?.items, { toClassOnly: true })
  @Type(() => InventoryLineDto)
  lines: InventoryLineDto[];
}

export class UpdatePurchaseRequestDto extends CreatePurchaseRequestDto {}

export class ApproveRejectDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(512)
  reason?: string;

  @ApiPropertyOptional({ example: 2, description: 'Delivery office (ship-to) selection.' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  shipToOfficeId?: number;

  @ApiPropertyOptional({ example: 1, description: 'Delivery store (ship-to) selection.' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  shipToStoreId?: number;
}

export class CreatePurchaseOrderDto {
  @ApiProperty({ example: 12, description: 'Selected approved Purchase Request ID (PR No source).' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  purchaseRequestId: number;

  @ApiPropertyOptional({ example: 3, description: 'Vendor for the PO (optional as per workflow).' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  vendorId?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  storeId?: number;

  @ApiPropertyOptional({ example: 2, description: 'Office to ship/deliver to.' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  shipToOfficeId?: number;

  @ApiPropertyOptional({ example: 1, description: 'Store to ship/deliver to.' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  shipToStoreId?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(512)
  remarks?: string;

  @ApiPropertyOptional({ example: 500 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  taxAmount?: number;

  @ApiPropertyOptional({ example: 200 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  shippingCost?: number;

  @ApiPropertyOptional({ example: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  discountAmount?: number;

  @ApiPropertyOptional({ example: '2026-07-01' })
  @IsOptional()
  @IsDateString()
  expectedDeliveryDate?: string;

  @ApiPropertyOptional({ enum: ['DRAFT', 'APPROVED', 'REJECTED'], description: 'Optional decision at PO creation time.' })
  @IsOptional()
  @IsString()
  @IsIn(['DRAFT', 'APPROVED', 'REJECTED'])
  status?: 'DRAFT' | 'APPROVED' | 'REJECTED';

  @ApiPropertyOptional({ description: 'Rejection reason when creating as REJECTED.' })
  @IsOptional()
  @IsString()
  @MaxLength(512)
  rejectionReason?: string;

  @ApiProperty({ type: [PurchaseOrderLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PurchaseOrderLineDto)
  lines: PurchaseOrderLineDto[];
}

export class UpdatePurchaseOrderDto extends CreatePurchaseOrderDto {}

export class GrnLineDto extends InventoryLineDto {
  @ApiPropertyOptional({ example: 12500, description: 'Received unit price for this GRN line.' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  unitPrice?: number;
}

export class CreateGrnDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  purchaseOrderId?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  storeId?: number;

  @ApiPropertyOptional({ example: 2, description: 'Office associated with this GRN.' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  officeId?: number;

  @ApiPropertyOptional({ example: 30, description: 'Invoice/Credit period in days (e.g., 30/60/90).' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  invoicePeriodDays?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(512)
  remarks?: string;

  @ApiProperty({ type: [GrnLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => GrnLineDto)
  lines: GrnLineDto[];
}

export class UpdateGrnDto extends CreateGrnDto {}

export class CreateIssuanceDto {
  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  storeId: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(256)
  issuedTo?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(512)
  remarks?: string;

  @ApiProperty({ type: [InventoryLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => InventoryLineDto)
  lines: InventoryLineDto[];
}

export class UpdateIssuanceDto extends CreateIssuanceDto {}

export class CreateReturnDto {
  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  storeId: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(128)
  sourceReference?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(512)
  remarks?: string;

  @ApiProperty({ type: [InventoryLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => InventoryLineDto)
  lines: InventoryLineDto[];
}

export class UpdateReturnDto extends CreateReturnDto {}

export class CreateTransferDto {
  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  fromStoreId: number;

  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  toStoreId: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(512)
  remarks?: string;

  @ApiProperty({ type: [InventoryLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => InventoryLineDto)
  lines: InventoryLineDto[];
}

export class UpdateTransferDto extends CreateTransferDto {}

export class InventoryCardQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  item_id?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  store_id?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  date_from?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  date_to?: string;
}

export class ReportQueryDto extends InventoryCardQueryDto {}

export class DropdownQueryDto {
  @ApiPropertyOptional({ example: 'stores,items,vendors,categories' })
  @IsOptional()
  @IsString()
  resources?: string;
}

export class GuardSearchQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  service_no?: string;
}

export class BulkItemsDto {
  @ApiProperty({ type: [CreateItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateItemDto)
  items: CreateItemDto[];
}

export class BulkIssuanceDto {
  @ApiProperty({ type: [CreateIssuanceDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateIssuanceDto)
  issuances: CreateIssuanceDto[];
}

export class DateRangeQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  date_from?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  date_to?: string;
}

export class InventoryStatusPatchDto {
  @ApiProperty({ enum: ['DRAFT', 'APPROVED', 'REJECTED', 'CONFIRMED'] })
  @IsString()
  @IsIn(['DRAFT', 'APPROVED', 'REJECTED', 'CONFIRMED'])
  status: 'DRAFT' | 'APPROVED' | 'REJECTED' | 'CONFIRMED';
}

export class ItemWorkflowSummaryQueryDto {
  @ApiPropertyOptional({ example: 12 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  itemId?: number;

  @ApiPropertyOptional({
    enum: ['ISSUANCE_MADE', 'GRN_MADE', 'ORDER_MADE', 'REQUEST_RECEIVED', 'NONE'],
  })
  @IsOptional()
  @IsString()
  @IsIn(['ISSUANCE_MADE', 'GRN_MADE', 'ORDER_MADE', 'REQUEST_RECEIVED', 'NONE'])
  status?: 'ISSUANCE_MADE' | 'GRN_MADE' | 'ORDER_MADE' | 'REQUEST_RECEIVED' | 'NONE';

  @ApiPropertyOptional({ example: '2026-05-01' })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({ example: '2026-05-31' })
  @IsOptional()
  @IsDateString()
  to?: string;
}
