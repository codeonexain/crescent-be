import { BadRequestException } from '@nestjs/common';
import { InventoryCoreService } from './inventory-core.service';
import { InventoryMovementsService } from './inventory-movements.service';
import { InventoryProcurementService } from './inventory-procurement.service';
import { InventoryService } from './inventory.service';

describe('InventoryService', () => {
  const prisma = {} as any;
  let movements: InventoryMovementsService;
  let procurement: InventoryProcurementService;
  let service: InventoryService;

  beforeEach(() => {
    const core = new InventoryCoreService(prisma);
    movements = new InventoryMovementsService(prisma, core);
    procurement = new InventoryProcurementService(prisma, core);
    service = new InventoryService(
      core,
      {} as any,
      {} as any,
      procurement,
      movements,
      {} as any,
      {} as any,
    );
  });

  it('rejects transfer to same store', async () => {
    await expect(
      service.createTransfer(
        {
          fromStoreId: 1,
          toStoreId: 1,
          lines: [{ itemId: 1, qty: 1 }],
        },
        1,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects PO creation when PR is not approved', async () => {
    jest.spyOn(procurement, 'getPurchaseRequest').mockResolvedValue({ status: 'DRAFT' } as any);
    await expect(
      service.createPurchaseOrder(
        {
          purchaseRequestId: 99,
          lines: [{ itemId: 1, qty: 1 }],
        },
        1,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
