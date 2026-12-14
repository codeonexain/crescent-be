export type IssueSaleKitParams = {
  saleId: number;
  saleCode: string;
  storeId: number;
  userId: number;
  deviceImei: string;
  simId?: number | null;
  accessory1Id?: number | null;
  accessory2Id?: number | null;
  accessory3Id?: number | null;
  assignedTechnicianUserId?: number | null;
  existingIssuanceId?: number | null;
};

export type IssueSaleKitResult =
  | { issuanceId: number; skipped: true }
  | { issuanceId: number; issuanceNo: string; skipped: false };

export type ReverseSaleIssuanceResult =
  | { reversed: false }
  | { reversed: true; issuanceId: number };
