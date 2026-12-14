import { Injectable } from '@nestjs/common';
import { InventoryCoreService } from './inventory-core.service';
import { InventorySetupService } from './inventory-setup.service';
import { InventoryItemsService } from './inventory-items.service';
import { InventoryProcurementService } from './inventory-procurement.service';
import { InventoryMovementsService } from './inventory-movements.service';
import { InventoryStockService } from './inventory-stock.service';
import { InventoryReportsService } from './inventory-reports.service';

/**
 * Facade over specialized inventory services.
 * Controllers and cross-module callers keep using InventoryService.
 */
@Injectable()
export class InventoryService {
  constructor(
    private readonly core: InventoryCoreService,
    private readonly setup: InventorySetupService,
    private readonly items: InventoryItemsService,
    private readonly procurement: InventoryProcurementService,
    private readonly movements: InventoryMovementsService,
    private readonly stock: InventoryStockService,
    private readonly reports: InventoryReportsService,
  ) {}

  nextCodeInTx(...args: Parameters<InventoryCoreService['nextCodeInTx']>) {
    return this.core.nextCodeInTx(...args) as ReturnType<InventoryCoreService['nextCodeInTx']>;
  }

  nextCode(...args: Parameters<InventoryCoreService['nextCode']>) {
    return this.core.nextCode(...args) as ReturnType<InventoryCoreService['nextCode']>;
  }

  getStockBalanceInTx(...args: Parameters<InventoryCoreService['getStockBalanceInTx']>) {
    return this.core.getStockBalanceInTx(...args) as ReturnType<InventoryCoreService['getStockBalanceInTx']>;
  }

  getStockBalance(...args: Parameters<InventoryCoreService['getStockBalance']>) {
    return this.core.getStockBalance(...args) as ReturnType<InventoryCoreService['getStockBalance']>;
  }

  ensureStockInTx(...args: Parameters<InventoryCoreService['ensureStockInTx']>) {
    return this.core.ensureStockInTx(...args) as ReturnType<InventoryCoreService['ensureStockInTx']>;
  }

  ensureStock(...args: Parameters<InventoryCoreService['ensureStock']>) {
    return this.core.ensureStock(...args) as ReturnType<InventoryCoreService['ensureStock']>;
  }

  toDate(...args: Parameters<InventoryCoreService['toDate']>) {
    return this.core.toDate(...args) as ReturnType<InventoryCoreService['toDate']>;
  }

  writeLedgerRows(...args: Parameters<InventoryCoreService['writeLedgerRows']>) {
    return this.core.writeLedgerRows(...args) as ReturnType<InventoryCoreService['writeLedgerRows']>;
  }

  parseSequentialCodeSuffix(...args: Parameters<InventoryCoreService['parseSequentialCodeSuffix']>) {
    return this.core.parseSequentialCodeSuffix(...args) as ReturnType<InventoryCoreService['parseSequentialCodeSuffix']>;
  }

  createStore(...args: Parameters<InventorySetupService['createStore']>) {
    return this.setup.createStore(...args) as ReturnType<InventorySetupService['createStore']>;
  }

  listStores(...args: Parameters<InventorySetupService['listStores']>) {
    return this.setup.listStores(...args) as ReturnType<InventorySetupService['listStores']>;
  }

  getStore(...args: Parameters<InventorySetupService['getStore']>) {
    return this.setup.getStore(...args) as ReturnType<InventorySetupService['getStore']>;
  }

  updateStore(...args: Parameters<InventorySetupService['updateStore']>) {
    return this.setup.updateStore(...args) as ReturnType<InventorySetupService['updateStore']>;
  }

  deleteStore(...args: Parameters<InventorySetupService['deleteStore']>) {
    return this.setup.deleteStore(...args) as ReturnType<InventorySetupService['deleteStore']>;
  }

  createCategory(...args: Parameters<InventorySetupService['createCategory']>) {
    return this.setup.createCategory(...args) as ReturnType<InventorySetupService['createCategory']>;
  }

  listCategories(...args: Parameters<InventorySetupService['listCategories']>) {
    return this.setup.listCategories(...args) as ReturnType<InventorySetupService['listCategories']>;
  }

  getCategory(...args: Parameters<InventorySetupService['getCategory']>) {
    return this.setup.getCategory(...args) as ReturnType<InventorySetupService['getCategory']>;
  }

  updateCategory(...args: Parameters<InventorySetupService['updateCategory']>) {
    return this.setup.updateCategory(...args) as ReturnType<InventorySetupService['updateCategory']>;
  }

  deleteCategory(...args: Parameters<InventorySetupService['deleteCategory']>) {
    return this.setup.deleteCategory(...args) as ReturnType<InventorySetupService['deleteCategory']>;
  }

  createSubCategory(...args: Parameters<InventorySetupService['createSubCategory']>) {
    return this.setup.createSubCategory(...args) as ReturnType<InventorySetupService['createSubCategory']>;
  }

  listSubCategories(...args: Parameters<InventorySetupService['listSubCategories']>) {
    return this.setup.listSubCategories(...args) as ReturnType<InventorySetupService['listSubCategories']>;
  }

  getSubCategory(...args: Parameters<InventorySetupService['getSubCategory']>) {
    return this.setup.getSubCategory(...args) as ReturnType<InventorySetupService['getSubCategory']>;
  }

  updateSubCategory(...args: Parameters<InventorySetupService['updateSubCategory']>) {
    return this.setup.updateSubCategory(...args) as ReturnType<InventorySetupService['updateSubCategory']>;
  }

  deleteSubCategory(...args: Parameters<InventorySetupService['deleteSubCategory']>) {
    return this.setup.deleteSubCategory(...args) as ReturnType<InventorySetupService['deleteSubCategory']>;
  }

  createGroup(...args: Parameters<InventorySetupService['createGroup']>) {
    return this.setup.createGroup(...args) as ReturnType<InventorySetupService['createGroup']>;
  }

  listGroups(...args: Parameters<InventorySetupService['listGroups']>) {
    return this.setup.listGroups(...args) as ReturnType<InventorySetupService['listGroups']>;
  }

  getGroup(...args: Parameters<InventorySetupService['getGroup']>) {
    return this.setup.getGroup(...args) as ReturnType<InventorySetupService['getGroup']>;
  }

  updateGroup(...args: Parameters<InventorySetupService['updateGroup']>) {
    return this.setup.updateGroup(...args) as ReturnType<InventorySetupService['updateGroup']>;
  }

  deleteGroup(...args: Parameters<InventorySetupService['deleteGroup']>) {
    return this.setup.deleteGroup(...args) as ReturnType<InventorySetupService['deleteGroup']>;
  }

  createVendor(...args: Parameters<InventorySetupService['createVendor']>) {
    return this.setup.createVendor(...args) as ReturnType<InventorySetupService['createVendor']>;
  }

  listVendors(...args: Parameters<InventorySetupService['listVendors']>) {
    return this.setup.listVendors(...args) as ReturnType<InventorySetupService['listVendors']>;
  }

  getVendor(...args: Parameters<InventorySetupService['getVendor']>) {
    return this.setup.getVendor(...args) as ReturnType<InventorySetupService['getVendor']>;
  }

  updateVendor(...args: Parameters<InventorySetupService['updateVendor']>) {
    return this.setup.updateVendor(...args) as ReturnType<InventorySetupService['updateVendor']>;
  }

  deleteVendor(...args: Parameters<InventorySetupService['deleteVendor']>) {
    return this.setup.deleteVendor(...args) as ReturnType<InventorySetupService['deleteVendor']>;
  }

  createItem(...args: Parameters<InventoryItemsService['createItem']>) {
    return this.items.createItem(...args) as ReturnType<InventoryItemsService['createItem']>;
  }

  listItems(...args: Parameters<InventoryItemsService['listItems']>) {
    return this.items.listItems(...args) as ReturnType<InventoryItemsService['listItems']>;
  }

  getItem(...args: Parameters<InventoryItemsService['getItem']>) {
    return this.items.getItem(...args) as ReturnType<InventoryItemsService['getItem']>;
  }

  getItemBySku(...args: Parameters<InventoryItemsService['getItemBySku']>) {
    return this.items.getItemBySku(...args) as ReturnType<InventoryItemsService['getItemBySku']>;
  }

  searchItems(...args: Parameters<InventoryItemsService['searchItems']>) {
    return this.items.searchItems(...args) as ReturnType<InventoryItemsService['searchItems']>;
  }

  listItemsWorkflowSummary(...args: Parameters<InventoryItemsService['listItemsWorkflowSummary']>) {
    return this.items.listItemsWorkflowSummary(...args) as ReturnType<InventoryItemsService['listItemsWorkflowSummary']>;
  }

  updateItem(...args: Parameters<InventoryItemsService['updateItem']>) {
    return this.items.updateItem(...args) as ReturnType<InventoryItemsService['updateItem']>;
  }

  deleteItem(...args: Parameters<InventoryItemsService['deleteItem']>) {
    return this.items.deleteItem(...args) as ReturnType<InventoryItemsService['deleteItem']>;
  }

  createPurchaseRequest(...args: Parameters<InventoryProcurementService['createPurchaseRequest']>) {
    return this.procurement.createPurchaseRequest(...args) as ReturnType<InventoryProcurementService['createPurchaseRequest']>;
  }

  listPurchaseRequests(...args: Parameters<InventoryProcurementService['listPurchaseRequests']>) {
    return this.procurement.listPurchaseRequests(...args) as ReturnType<InventoryProcurementService['listPurchaseRequests']>;
  }

  getPurchaseRequest(...args: Parameters<InventoryProcurementService['getPurchaseRequest']>) {
    return this.procurement.getPurchaseRequest(...args) as ReturnType<InventoryProcurementService['getPurchaseRequest']>;
  }

  updatePurchaseRequest(...args: Parameters<InventoryProcurementService['updatePurchaseRequest']>) {
    return this.procurement.updatePurchaseRequest(...args) as ReturnType<InventoryProcurementService['updatePurchaseRequest']>;
  }

  deletePurchaseRequest(...args: Parameters<InventoryProcurementService['deletePurchaseRequest']>) {
    return this.procurement.deletePurchaseRequest(...args) as ReturnType<InventoryProcurementService['deletePurchaseRequest']>;
  }

  approvePurchaseRequest(...args: Parameters<InventoryProcurementService['approvePurchaseRequest']>) {
    return this.procurement.approvePurchaseRequest(...args) as ReturnType<InventoryProcurementService['approvePurchaseRequest']>;
  }

  rejectPurchaseRequest(...args: Parameters<InventoryProcurementService['rejectPurchaseRequest']>) {
    return this.procurement.rejectPurchaseRequest(...args) as ReturnType<InventoryProcurementService['rejectPurchaseRequest']>;
  }

  createPurchaseOrder(...args: Parameters<InventoryProcurementService['createPurchaseOrder']>) {
    return this.procurement.createPurchaseOrder(...args) as ReturnType<InventoryProcurementService['createPurchaseOrder']>;
  }

  listPurchaseOrders(...args: Parameters<InventoryProcurementService['listPurchaseOrders']>) {
    return this.procurement.listPurchaseOrders(...args) as ReturnType<InventoryProcurementService['listPurchaseOrders']>;
  }

  getPurchaseOrder(...args: Parameters<InventoryProcurementService['getPurchaseOrder']>) {
    return this.procurement.getPurchaseOrder(...args) as ReturnType<InventoryProcurementService['getPurchaseOrder']>;
  }

  updatePurchaseOrder(...args: Parameters<InventoryProcurementService['updatePurchaseOrder']>) {
    return this.procurement.updatePurchaseOrder(...args) as ReturnType<InventoryProcurementService['updatePurchaseOrder']>;
  }

  deletePurchaseOrder(...args: Parameters<InventoryProcurementService['deletePurchaseOrder']>) {
    return this.procurement.deletePurchaseOrder(...args) as ReturnType<InventoryProcurementService['deletePurchaseOrder']>;
  }

  approvePurchaseOrder(...args: Parameters<InventoryProcurementService['approvePurchaseOrder']>) {
    return this.procurement.approvePurchaseOrder(...args) as ReturnType<InventoryProcurementService['approvePurchaseOrder']>;
  }

  rejectPurchaseOrder(...args: Parameters<InventoryProcurementService['rejectPurchaseOrder']>) {
    return this.procurement.rejectPurchaseOrder(...args) as ReturnType<InventoryProcurementService['rejectPurchaseOrder']>;
  }

  generatePurchaseOrderPdf(...args: Parameters<InventoryProcurementService['generatePurchaseOrderPdf']>) {
    return this.procurement.generatePurchaseOrderPdf(...args) as ReturnType<InventoryProcurementService['generatePurchaseOrderPdf']>;
  }

  createGrn(...args: Parameters<InventoryProcurementService['createGrn']>) {
    return this.procurement.createGrn(...args) as ReturnType<InventoryProcurementService['createGrn']>;
  }

  listGrn(...args: Parameters<InventoryProcurementService['listGrn']>) {
    return this.procurement.listGrn(...args) as ReturnType<InventoryProcurementService['listGrn']>;
  }

  getGrn(...args: Parameters<InventoryProcurementService['getGrn']>) {
    return this.procurement.getGrn(...args) as ReturnType<InventoryProcurementService['getGrn']>;
  }

  updateGrn(...args: Parameters<InventoryProcurementService['updateGrn']>) {
    return this.procurement.updateGrn(...args) as ReturnType<InventoryProcurementService['updateGrn']>;
  }

  deleteGrn(...args: Parameters<InventoryProcurementService['deleteGrn']>) {
    return this.procurement.deleteGrn(...args) as ReturnType<InventoryProcurementService['deleteGrn']>;
  }

  confirmGrn(...args: Parameters<InventoryProcurementService['confirmGrn']>) {
    return this.procurement.confirmGrn(...args) as ReturnType<InventoryProcurementService['confirmGrn']>;
  }

  getGrnByPurchaseOrder(...args: Parameters<InventoryProcurementService['getGrnByPurchaseOrder']>) {
    return this.procurement.getGrnByPurchaseOrder(...args) as ReturnType<InventoryProcurementService['getGrnByPurchaseOrder']>;
  }

  prefillGrnByPurchaseOrder(...args: Parameters<InventoryProcurementService['prefillGrnByPurchaseOrder']>) {
    return this.procurement.prefillGrnByPurchaseOrder(...args) as ReturnType<InventoryProcurementService['prefillGrnByPurchaseOrder']>;
  }

  createIssuanceInTx(...args: Parameters<InventoryMovementsService['createIssuanceInTx']>) {
    return this.movements.createIssuanceInTx(...args) as ReturnType<InventoryMovementsService['createIssuanceInTx']>;
  }

  createIssuance(...args: Parameters<InventoryMovementsService['createIssuance']>) {
    return this.movements.createIssuance(...args) as ReturnType<InventoryMovementsService['createIssuance']>;
  }

  listIssuance(...args: Parameters<InventoryMovementsService['listIssuance']>) {
    return this.movements.listIssuance(...args) as ReturnType<InventoryMovementsService['listIssuance']>;
  }

  getIssuance(...args: Parameters<InventoryMovementsService['getIssuance']>) {
    return this.movements.getIssuance(...args) as ReturnType<InventoryMovementsService['getIssuance']>;
  }

  updateIssuance(...args: Parameters<InventoryMovementsService['updateIssuance']>) {
    return this.movements.updateIssuance(...args) as ReturnType<InventoryMovementsService['updateIssuance']>;
  }

  reverseIssuanceInTx(...args: Parameters<InventoryMovementsService['reverseIssuanceInTx']>) {
    return this.movements.reverseIssuanceInTx(...args) as ReturnType<InventoryMovementsService['reverseIssuanceInTx']>;
  }

  deleteIssuance(...args: Parameters<InventoryMovementsService['deleteIssuance']>) {
    return this.movements.deleteIssuance(...args) as ReturnType<InventoryMovementsService['deleteIssuance']>;
  }

  createReturn(...args: Parameters<InventoryMovementsService['createReturn']>) {
    return this.movements.createReturn(...args) as ReturnType<InventoryMovementsService['createReturn']>;
  }

  listReturns(...args: Parameters<InventoryMovementsService['listReturns']>) {
    return this.movements.listReturns(...args) as ReturnType<InventoryMovementsService['listReturns']>;
  }

  getReturn(...args: Parameters<InventoryMovementsService['getReturn']>) {
    return this.movements.getReturn(...args) as ReturnType<InventoryMovementsService['getReturn']>;
  }

  updateReturn(...args: Parameters<InventoryMovementsService['updateReturn']>) {
    return this.movements.updateReturn(...args) as ReturnType<InventoryMovementsService['updateReturn']>;
  }

  deleteReturn(...args: Parameters<InventoryMovementsService['deleteReturn']>) {
    return this.movements.deleteReturn(...args) as ReturnType<InventoryMovementsService['deleteReturn']>;
  }

  createTransfer(...args: Parameters<InventoryMovementsService['createTransfer']>) {
    return this.movements.createTransfer(...args) as ReturnType<InventoryMovementsService['createTransfer']>;
  }

  listTransfers(...args: Parameters<InventoryMovementsService['listTransfers']>) {
    return this.movements.listTransfers(...args) as ReturnType<InventoryMovementsService['listTransfers']>;
  }

  getTransfer(...args: Parameters<InventoryMovementsService['getTransfer']>) {
    return this.movements.getTransfer(...args) as ReturnType<InventoryMovementsService['getTransfer']>;
  }

  updateTransfer(...args: Parameters<InventoryMovementsService['updateTransfer']>) {
    return this.movements.updateTransfer(...args) as ReturnType<InventoryMovementsService['updateTransfer']>;
  }

  deleteTransfer(...args: Parameters<InventoryMovementsService['deleteTransfer']>) {
    return this.movements.deleteTransfer(...args) as ReturnType<InventoryMovementsService['deleteTransfer']>;
  }

  inventoryCard(...args: Parameters<InventoryReportsService['inventoryCard']>) {
    return this.reports.inventoryCard(...args) as ReturnType<InventoryReportsService['inventoryCard']>;
  }

  reportStock(...args: Parameters<InventoryReportsService['reportStock']>) {
    return this.reports.reportStock(...args) as ReturnType<InventoryReportsService['reportStock']>;
  }

  reportIssuance(...args: Parameters<InventoryReportsService['reportIssuance']>) {
    return this.reports.reportIssuance(...args) as ReturnType<InventoryReportsService['reportIssuance']>;
  }

  reportReturns(...args: Parameters<InventoryReportsService['reportReturns']>) {
    return this.reports.reportReturns(...args) as ReturnType<InventoryReportsService['reportReturns']>;
  }

  reportTransfers(...args: Parameters<InventoryReportsService['reportTransfers']>) {
    return this.reports.reportTransfers(...args) as ReturnType<InventoryReportsService['reportTransfers']>;
  }

  reportPurchase(...args: Parameters<InventoryReportsService['reportPurchase']>) {
    return this.reports.reportPurchase(...args) as ReturnType<InventoryReportsService['reportPurchase']>;
  }

  reportPurchaseRequests(...args: Parameters<InventoryReportsService['reportPurchaseRequests']>) {
    return this.reports.reportPurchaseRequests(...args) as ReturnType<InventoryReportsService['reportPurchaseRequests']>;
  }

  reportGrn(...args: Parameters<InventoryReportsService['reportGrn']>) {
    return this.reports.reportGrn(...args) as ReturnType<InventoryReportsService['reportGrn']>;
  }

  reportStockByOffice(...args: Parameters<InventoryReportsService['reportStockByOffice']>) {
    return this.reports.reportStockByOffice(...args) as ReturnType<InventoryReportsService['reportStockByOffice']>;
  }

  reportOpenPurchaseOrders(...args: Parameters<InventoryReportsService['reportOpenPurchaseOrders']>) {
    return this.reports.reportOpenPurchaseOrders(...args) as ReturnType<InventoryReportsService['reportOpenPurchaseOrders']>;
  }

  reportGrnVsIssued(...args: Parameters<InventoryReportsService['reportGrnVsIssued']>) {
    return this.reports.reportGrnVsIssued(...args) as ReturnType<InventoryReportsService['reportGrnVsIssued']>;
  }

  reportLowStockByStore(...args: Parameters<InventoryReportsService['reportLowStockByStore']>) {
    return this.reports.reportLowStockByStore(...args) as ReturnType<InventoryReportsService['reportLowStockByStore']>;
  }

  overviewItems(...args: Parameters<InventoryReportsService['overviewItems']>) {
    return this.reports.overviewItems(...args) as ReturnType<InventoryReportsService['overviewItems']>;
  }

  overviewPurchaseRequests(...args: Parameters<InventoryReportsService['overviewPurchaseRequests']>) {
    return this.reports.overviewPurchaseRequests(...args) as ReturnType<InventoryReportsService['overviewPurchaseRequests']>;
  }

  listAvailableDeviceUnits(...args: Parameters<InventoryStockService['listAvailableDeviceUnits']>) {
    return this.stock.listAvailableDeviceUnits(...args) as ReturnType<InventoryStockService['listAvailableDeviceUnits']>;
  }

  dropdownVendors(...args: Parameters<InventoryStockService['dropdownVendors']>) {
    return this.stock.dropdownVendors(...args) as ReturnType<InventoryStockService['dropdownVendors']>;
  }

  dropdowns(...args: Parameters<InventoryStockService['dropdowns']>) {
    return this.stock.dropdowns(...args) as ReturnType<InventoryStockService['dropdowns']>;
  }

  dashboardStats(...args: Parameters<InventoryStockService['dashboardStats']>) {
    return this.stock.dashboardStats(...args) as ReturnType<InventoryStockService['dashboardStats']>;
  }

  lowStockItems(...args: Parameters<InventoryStockService['lowStockItems']>) {
    return this.stock.lowStockItems(...args) as ReturnType<InventoryStockService['lowStockItems']>;
  }

  outOfStockItems(...args: Parameters<InventoryStockService['outOfStockItems']>) {
    return this.stock.outOfStockItems(...args) as ReturnType<InventoryStockService['outOfStockItems']>;
  }
}
