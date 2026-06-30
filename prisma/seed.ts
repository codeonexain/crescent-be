import { PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';
import { PORTAL_PERMISSION_DEFS } from '../src/common/rbac/portal-permissions';

const prisma = new PrismaClient();

const ADMIN_ROLE = 'System Administrator';
const ADMIN_EMAIL = 'admin@crescent.com';
const ADMIN_PASSWORD = 'Admin123';

async function seedPakistanMockCatalog() {
  // Offices / Zones (common PK footprint for ops teams)
  const offices = ['Karachi', 'Lahore', 'Islamabad', 'Rawalpindi', 'Faisalabad', 'Multan', 'Peshawar', 'Quetta'];
  for (const officeName of offices) {
    await prisma.office.upsert({
      where: { officeName },
      create: { officeName, isActive: true },
      update: { isActive: true },
    });
  }

  const [karachiOffice, lahoreOffice, islamabadOffice] = await Promise.all([
    prisma.office.findUniqueOrThrow({ where: { officeName: 'Karachi' } }),
    prisma.office.findUniqueOrThrow({ where: { officeName: 'Lahore' } }),
    prisma.office.findUniqueOrThrow({ where: { officeName: 'Islamabad' } }),
  ]);

  const zones: Array<{ officeId: number; zoneName: string }> = [
    { officeId: karachiOffice.officeId, zoneName: 'Karachi Central' },
    { officeId: karachiOffice.officeId, zoneName: 'Karachi East' },
    { officeId: karachiOffice.officeId, zoneName: 'Karachi South' },
    { officeId: lahoreOffice.officeId, zoneName: 'Lahore Central' },
    { officeId: lahoreOffice.officeId, zoneName: 'Lahore Cantt' },
    { officeId: islamabadOffice.officeId, zoneName: 'Islamabad F-6/F-7' },
    { officeId: islamabadOffice.officeId, zoneName: 'Islamabad G-10/G-11' },
  ];
  for (const z of zones) {
    await prisma.zone.upsert({
      where: { officeId_zoneName: { officeId: z.officeId, zoneName: z.zoneName } },
      create: { ...z, isActive: true },
      update: { isActive: true },
    });
  }

  // Cities / Vendors (Pakistan market)
  const cities = [
    'Karachi',
    'Lahore',
    'Islamabad',
    'Rawalpindi',
    'Faisalabad',
    'Multan',
    'Peshawar',
    'Quetta',
    'Gujranwala',
    'Sialkot',
    'Hyderabad',
  ];
  for (const cityName of cities) {
    await prisma.city.upsert({
      where: { cityName },
      create: { cityName, isActive: true },
      update: { isActive: true },
    });
  }

  for (const officeName of offices) {
    const city = await prisma.city.findUnique({ where: { cityName: officeName } });
    if (!city) continue;
    await prisma.office.update({
      where: { officeName },
      data: { cityId: city.cityId },
    });
  }

  const cityKarachi = await prisma.city.findUniqueOrThrow({ where: { cityName: 'Karachi' } });
  const cityLahore = await prisma.city.findUniqueOrThrow({ where: { cityName: 'Lahore' } });

  const vendors: Array<{
    vendorName: string;
    cityId?: number;
    address?: string;
    emailId?: string;
    contactPerson?: string;
    primaryMobile?: string;
  }> = [
    {
      vendorName: 'Crescent Electronics (Karachi)',
      cityId: cityKarachi.cityId,
      address: 'Shahrah-e-Faisal, Karachi',
      emailId: 'sales.khi@crescent.example',
      contactPerson: 'Ahsan Ali',
      primaryMobile: '+923001234567',
    },
    {
      vendorName: 'Crescent Electronics (Lahore)',
      cityId: cityLahore.cityId,
      address: 'Gulberg, Lahore',
      emailId: 'sales.lhr@crescent.example',
      contactPerson: 'Hira Khan',
      primaryMobile: '+923111234567',
    },
    {
      vendorName: 'Tracker Parts Hub',
      cityId: cityKarachi.cityId,
      address: 'Saddar, Karachi',
      emailId: 'orders@trackerparts.example',
      contactPerson: 'Umer Farooq',
      primaryMobile: '+923331234567',
    },
  ];
  for (const v of vendors) {
    await prisma.vendor.upsert({
      where: { vendorName: v.vendorName },
      create: { ...v, isActive: true },
      update: { ...v, isActive: true },
    });
  }

  // Products (tracker offerings)
  const products = [
    'Vehicle Tracker (4G)',
    'Motorbike Tracker (2G/4G)',
    'Asset Tracker (Battery)',
    'Fleet Management',
    'Fuel Monitoring',
    'Insurance Tracker',
  ];
  for (const productName of products) {
    await prisma.product.upsert({
      where: { productName },
      create: { productName, isActive: true },
      update: { isActive: true },
    });
  }

  // Devices (tracker models — physical IMEIs live on inventory units, not catalog rows)
  const deviceModels = [
    'Tracker X1 (4G)',
    'Tracker X2 (4G + Relay)',
    'Tracker Pro (CAN + Fuel)',
    'OBD Tracker (4G)',
    'Motorbike Mini Tracker',
  ];
  for (const deviceName of deviceModels) {
    await prisma.device.upsert({
      where: { deviceName },
      create: { deviceName, isActive: true },
      update: { isActive: true, imei: null },
    });
  }

  const deviceUnits: Array<{ deviceName: string; imei: string }> = [
    { deviceName: 'Tracker X1 (4G)', imei: '860123456789001' },
    { deviceName: 'Tracker X2 (4G + Relay)', imei: '860123456789002' },
    { deviceName: 'Tracker Pro (CAN + Fuel)', imei: '860123456789003' },
    { deviceName: 'OBD Tracker (4G)', imei: '860123456789004' },
    { deviceName: 'Motorbike Mini Tracker', imei: '860123456789005' },
  ];

  // SIMs / Combos / Accessories
  const sims = ['Jazz 4G IoT', 'Zong 4G M2M', 'Ufone IoT', 'Telenor 4G'];
  for (const simName of sims) {
    await prisma.sim.upsert({
      where: { simName },
      create: { simName, isActive: true },
      update: { isActive: true },
    });
  }

  const combos = ['Tracker + SIM + Installation', 'Tracker + Relay + Installation', 'Tracker + Fuel Sensor + Installation'];
  for (const comboName of combos) {
    await prisma.deviceCombo.upsert({
      where: { comboName },
      create: { comboName, isActive: true },
      update: { isActive: true },
    });
  }

  const accessories = [
    'Relay (12V)',
    'Wiring Harness',
    'GPS Antenna',
    'SOS Button',
    'Immobilizer Switch',
    'Fuel Sensor (Capacitive)',
  ];
  for (const accessoryName of accessories) {
    await prisma.accessory.upsert({
      where: { accessoryName },
      create: { accessoryName, isActive: true },
      update: { isActive: true },
    });
  }

  // Banks (Pakistan)
  const banks: Array<{ bankName: string; bankCode: string }> = [
    { bankName: 'Habib Bank Limited', bankCode: 'HBL' },
    { bankName: 'United Bank Limited', bankCode: 'UBL' },
    { bankName: 'MCB Bank Limited', bankCode: 'MCB' },
    { bankName: 'Allied Bank Limited', bankCode: 'ABL' },
    { bankName: 'Meezan Bank Limited', bankCode: 'MEZN' },
    { bankName: 'Bank Alfalah Limited', bankCode: 'BAFL' },
    { bankName: 'Faysal Bank Limited', bankCode: 'FAYS' },
    { bankName: 'Standard Chartered Bank (Pakistan)', bankCode: 'SCBL' },
  ];

  for (const b of banks) {
    await prisma.bank.upsert({
      where: { bankName: b.bankName },
      create: { ...b, isActive: true },
      update: { bankCode: b.bankCode, isActive: true },
    });
  }

  // Bank accounts with PK-format IBANs (mock, deterministic)
  const scbl = await prisma.bank.findUniqueOrThrow({ where: { bankName: 'Standard Chartered Bank (Pakistan)' } });
  const meezan = await prisma.bank.findUniqueOrThrow({ where: { bankName: 'Meezan Bank Limited' } });
  const hbl = await prisma.bank.findUniqueOrThrow({ where: { bankName: 'Habib Bank Limited' } });

  const bankAccounts: Array<{
    bankId: number;
    accountNo: string;
    iban: string;
    branchCode?: string;
    branch?: string;
  }> = [
    {
      bankId: scbl.bankId,
      accountNo: '001234567890',
      iban: 'PK36SCBL0000001123456702',
      branchCode: '0000',
      branch: 'Karachi Main',
    },
    {
      bankId: meezan.bankId,
      accountNo: '009876543210',
      iban: 'PK70MEZN0000000987654321',
      branchCode: '0000',
      branch: 'Lahore Gulberg',
    },
    {
      bankId: hbl.bankId,
      accountNo: '000112233445',
      iban: 'PK91HABB0000000123456789',
      branchCode: '0000',
      branch: 'Islamabad Blue Area',
    },
  ];

  for (const a of bankAccounts) {
    await prisma.bankAccount.upsert({
      where: { iban: a.iban },
      create: { ...a, isActive: true },
      update: { ...a, isActive: true },
    });
  }

  // Client categories / Packages (common sales defaults)
  const clientCategories = ['Residential', 'Commercial', 'Corporate', 'Government'];
  for (const categoryName of clientCategories) {
    await prisma.clientCategory.upsert({
      where: { categoryName },
      create: { categoryName, isActive: true },
      update: { isActive: true },
    });
  }

  const packages: Array<{ packageName: string; minCharges: number; minRenewalCharges: number }> = [
    { packageName: 'Basic Tracking', minCharges: 4500, minRenewalCharges: 1500 },
    { packageName: 'Standard Tracking', minCharges: 6500, minRenewalCharges: 2000 },
    { packageName: 'Premium Tracking', minCharges: 9500, minRenewalCharges: 3000 },
  ];
  for (const p of packages) {
    await prisma.package.upsert({
      where: { packageName: p.packageName },
      create: { ...p, isActive: true },
      update: { minCharges: p.minCharges, minRenewalCharges: p.minRenewalCharges, isActive: true },
    });
  }

  // Inventory lookups + a few tracker items (commonly tracked in PK ops)
  const stores: Array<{ storeName: string; location: string; officeName: string }> = [
    { storeName: 'Karachi Warehouse', location: 'Karachi', officeName: 'Karachi' },
    { storeName: 'Lahore Warehouse', location: 'Lahore', officeName: 'Lahore' },
    { storeName: 'Islamabad Store', location: 'Islamabad', officeName: 'Islamabad' },
  ];
  for (const s of stores) {
    const office = await prisma.office.findUniqueOrThrow({ where: { officeName: s.officeName } });
    await prisma.invStore.upsert({
      where: { storeName: s.storeName },
      create: { storeName: s.storeName, location: s.location, officeId: office.officeId, isActive: true },
      update: { location: s.location, officeId: office.officeId, isActive: true },
    });
  }

  const invCategories = ['Trackers', 'Accessories', 'SIMs', 'Sensors'];
  for (const categoryName of invCategories) {
    await prisma.invCategory.upsert({
      where: { categoryName },
      create: { categoryName, isActive: true },
      update: { isActive: true },
    });
  }

  const trackersCat = await prisma.invCategory.findUniqueOrThrow({ where: { categoryName: 'Trackers' } });
  const accessoriesCat = await prisma.invCategory.findUniqueOrThrow({ where: { categoryName: 'Accessories' } });
  const simsCat = await prisma.invCategory.findUniqueOrThrow({ where: { categoryName: 'SIMs' } });
  const sensorsCat = await prisma.invCategory.findUniqueOrThrow({ where: { categoryName: 'Sensors' } });

  const subCats: Array<{ categoryId: number; subCategoryName: string }> = [
    { categoryId: trackersCat.categoryId, subCategoryName: 'Vehicle Tracker' },
    { categoryId: trackersCat.categoryId, subCategoryName: 'Motorbike Tracker' },
    { categoryId: accessoriesCat.categoryId, subCategoryName: 'Wiring & Relays' },
    { categoryId: simsCat.categoryId, subCategoryName: 'IoT SIM' },
    { categoryId: sensorsCat.categoryId, subCategoryName: 'Fuel Sensors' },
  ];
  for (const sc of subCats) {
    await prisma.invSubCategory.upsert({
      where: { categoryId_subCategoryName: { categoryId: sc.categoryId, subCategoryName: sc.subCategoryName } },
      create: { ...sc, isActive: true },
      update: { isActive: true },
    });
  }

  const groupNames = ['Tracker Hardware', 'Install Accessories', 'SIM Stock', 'Sensors'];
  for (const groupName of groupNames) {
    await prisma.invGroup.upsert({
      where: { groupName },
      create: { groupName, description: `${groupName} (seed)`, isActive: true },
      update: { isActive: true },
    });
  }

  const invVendors: Array<{
    vendorName: string;
    cityName: string;
    contactPerson?: string;
    phone?: string;
    email?: string;
    address?: string;
  }> = [
      {
        vendorName: 'Pakistan Tracker Distributors',
        cityName: 'Karachi',
        contactPerson: 'Bilal Ahmed',
        phone: '+923211234567',
        email: 'billing@pktrackdist.example',
        address: 'I.I. Chundrigar Rd, Karachi',
      },
      {
        vendorName: 'Lahore Electronics Supply',
        cityName: 'Lahore',
        contactPerson: 'Sana Iqbal',
        phone: '+923221234567',
        email: 'sales@lhrsupply.example',
        address: 'Hall Road, Lahore',
      },
    ];
  for (const v of invVendors) {
    const { cityName, ...vendorData } = v;
    const city = await prisma.city.findUnique({ where: { cityName } });
    await prisma.invVendor.upsert({
      where: { vendorName: v.vendorName },
      create: { ...vendorData, cityId: city?.cityId, isActive: true },
      update: { ...vendorData, cityId: city?.cityId, isActive: true },
    });
  }

  const trackerVehicleSub = await prisma.invSubCategory.findUniqueOrThrow({
    where: { categoryId_subCategoryName: { categoryId: trackersCat.categoryId, subCategoryName: 'Vehicle Tracker' } },
  });
  const trackerBikeSub = await prisma.invSubCategory.findUniqueOrThrow({
    where: { categoryId_subCategoryName: { categoryId: trackersCat.categoryId, subCategoryName: 'Motorbike Tracker' } },
  });
  const wiringSub = await prisma.invSubCategory.findUniqueOrThrow({
    where: { categoryId_subCategoryName: { categoryId: accessoriesCat.categoryId, subCategoryName: 'Wiring & Relays' } },
  });
  const simSub = await prisma.invSubCategory.findUniqueOrThrow({
    where: { categoryId_subCategoryName: { categoryId: simsCat.categoryId, subCategoryName: 'IoT SIM' } },
  });
  const fuelSub = await prisma.invSubCategory.findUniqueOrThrow({
    where: { categoryId_subCategoryName: { categoryId: sensorsCat.categoryId, subCategoryName: 'Fuel Sensors' } },
  });

  const groupTracker = await prisma.invGroup.findUniqueOrThrow({ where: { groupName: 'Tracker Hardware' } });
  const groupAcc = await prisma.invGroup.findUniqueOrThrow({ where: { groupName: 'Install Accessories' } });
  const groupSim = await prisma.invGroup.findUniqueOrThrow({ where: { groupName: 'SIM Stock' } });
  const groupSensor = await prisma.invGroup.findUniqueOrThrow({ where: { groupName: 'Sensors' } });

  const items: Array<{
    sku: string;
    itemName: string;
    categoryId: number;
    subCategoryId: number;
    groupId: number;
    uom: string;
    ssnSidn?: string;
    description?: string;
    amount?: number;
    taxAmount?: number;
    totalAmount?: number;
    reorderLevel?: number;
  }> = [
    {
      sku: 'IMEI-860123456789012',
      itemName: 'Tracker X1 (4G) - Vehicle Unit',
      categoryId: trackersCat.categoryId,
      subCategoryId: trackerVehicleSub.subCategoryId,
      groupId: groupTracker.groupId,
      uom: 'pcs',
      ssnSidn: 'SSN-PK-X1-0001 / SIDN-0001',
      description: '4G GPS tracker with relay support (mock seed).',
      amount: 4200,
      taxAmount: 756,
      totalAmount: 4956,
      reorderLevel: 10,
    },
    {
      sku: 'IMEI-860123456789013',
      itemName: 'Motorbike Mini Tracker - Unit',
      categoryId: trackersCat.categoryId,
      subCategoryId: trackerBikeSub.subCategoryId,
      groupId: groupTracker.groupId,
      uom: 'pcs',
      ssnSidn: 'SSN-PK-MINI-0001 / SIDN-0002',
      description: 'Compact tracker for bikes (mock seed).',
      amount: 2800,
      taxAmount: 504,
      totalAmount: 3304,
      reorderLevel: 15,
    },
    {
      sku: 'ACC-RELAY-12V-001',
      itemName: 'Relay 12V (Immobilizer)',
      categoryId: accessoriesCat.categoryId,
      subCategoryId: wiringSub.subCategoryId,
      groupId: groupAcc.groupId,
      uom: 'pcs',
      description: '12V automotive relay for immobilization (mock seed).',
      amount: 250,
      taxAmount: 45,
      totalAmount: 295,
      reorderLevel: 50,
    },
    {
      sku: 'SIM-JAZZ-IOT-001',
      itemName: 'Jazz 4G IoT SIM',
      categoryId: simsCat.categoryId,
      subCategoryId: simSub.subCategoryId,
      groupId: groupSim.groupId,
      uom: 'pcs',
      description: 'IoT SIM for tracker connectivity (mock seed).',
      amount: 300,
      taxAmount: 54,
      totalAmount: 354,
      reorderLevel: 100,
    },
    {
      sku: 'SENS-FUEL-CAP-001',
      itemName: 'Fuel Sensor (Capacitive)',
      categoryId: sensorsCat.categoryId,
      subCategoryId: fuelSub.subCategoryId,
      groupId: groupSensor.groupId,
      uom: 'pcs',
      description: 'Fuel monitoring sensor (mock seed).',
      amount: 6500,
      taxAmount: 1170,
      totalAmount: 7670,
      reorderLevel: 5,
    },
  ];

  for (const it of items) {
    await prisma.invItem.upsert({
      where: { sku: it.sku },
      create: { ...it, isActive: true },
      update: { ...it, isActive: true },
    });
  }

  const karachiStore = await prisma.invStore.findUniqueOrThrow({ where: { storeName: 'Karachi Warehouse' } });

  for (const device of deviceUnits) {
    await prisma.invItem.upsert({
      where: { sku: `IMEI-${device.imei}` },
      create: {
        sku: `IMEI-${device.imei}`,
        itemName: `${device.deviceName} - Unit`,
        categoryId: trackersCat.categoryId,
        subCategoryId: trackerVehicleSub.subCategoryId,
        groupId: groupTracker.groupId,
        uom: 'pcs',
        ssnSidn: `SSN-PK-${device.imei.slice(-4)} / SIDN-${device.imei.slice(-4)}`,
        description: `Seeded physical unit for ${device.deviceName}.`,
        amount: 4200,
        taxAmount: 756,
        totalAmount: 4956,
        reorderLevel: 0,
        isActive: true,
      },
      update: { isActive: true },
    });
  }

  const stockItems = await prisma.invItem.findMany({
    where: {
      OR: [
        { sku: { in: items.map((it) => it.sku) } },
        { sku: { startsWith: 'IMEI-860123456789' } },
      ],
    },
  });

  for (const stockItem of stockItems) {
    const openingQty = stockItem.sku.startsWith('IMEI-') ? 1 : 25;
    const existingOpening = await prisma.invStockLedger.count({
      where: {
        itemId: stockItem.itemId,
        storeId: karachiStore.storeId,
        referenceType: 'SEED',
      },
    });
    if (existingOpening > 0) continue;

    await prisma.invStockLedger.create({
      data: {
        movementType: 'GRN_IN',
        itemId: stockItem.itemId,
        storeId: karachiStore.storeId,
        qtyIn: openingQty,
        qtyOut: 0,
        referenceType: 'SEED',
        referenceId: stockItem.itemId,
        remarks: 'Opening stock (seed)',
      },
    });
  }

  await seedTechniciansAndCatalogLinks({
    karachiOffice,
    lahoreOffice,
    islamabadOffice,
  });
}

async function seedTechniciansAndCatalogLinks(offices: {
  karachiOffice: { officeId: number };
  lahoreOffice: { officeId: number };
  islamabadOffice: { officeId: number };
}) {
  const techRole = await prisma.role.upsert({
    where: { roleName: 'Technician' },
    create: {
      roleName: 'Technician',
      description: 'Field installation technician (seed)',
      isActive: true,
    },
    update: { isActive: true },
  });

  const technicianPermissionCodes = [
    'operations.view',
    'technician.view',
    'technician.install.complete',
    'technician.install.edit',
    'setup.masters.view',
  ];
  const techPerms = await prisma.permission.findMany({
    where: { permissionCode: { in: technicianPermissionCodes } },
  });
  for (const perm of techPerms) {
    await prisma.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: techRole.roleId, permissionId: perm.permissionId } },
      create: { roleId: techRole.roleId, permissionId: perm.permissionId },
      update: {},
    });
  }

  const adminUser = await prisma.appUser.findUniqueOrThrow({ where: { email: ADMIN_EMAIL } });
  const techPasswordHash = await argon2.hash('Tech12345');

  const technicians: Array<{
    email: string;
    cnic: string;
    contactNo: string;
    emailId: string;
    zoneName: string;
    officeId: number;
  }> = [
    {
      email: 'tech.khi1@crescent.example',
      cnic: '42201-1111111-1',
      contactNo: '+923001111111',
      emailId: 'tech.khi1@crescent.example',
      zoneName: 'Karachi Central',
      officeId: offices.karachiOffice.officeId,
    },
    {
      email: 'tech.khi2@crescent.example',
      cnic: '42201-2222222-2',
      contactNo: '+923002222222',
      emailId: 'tech.khi2@crescent.example',
      zoneName: 'Karachi East',
      officeId: offices.karachiOffice.officeId,
    },
    {
      email: 'tech.lhr1@crescent.example',
      cnic: '35201-3333333-3',
      contactNo: '+923003333333',
      emailId: 'tech.lhr1@crescent.example',
      zoneName: 'Lahore Central',
      officeId: offices.lahoreOffice.officeId,
    },
    {
      email: 'tech.isb1@crescent.example',
      cnic: '61101-4444444-4',
      contactNo: '+923004444444',
      emailId: 'tech.isb1@crescent.example',
      zoneName: 'Islamabad F-6/F-7',
      officeId: offices.islamabadOffice.officeId,
    },
  ];

  for (const tech of technicians) {
    const user = await prisma.appUser.upsert({
      where: { email: tech.email },
      create: {
        email: tech.email,
        passwordHash: techPasswordHash,
        dob: new Date('1992-06-15T00:00:00.000Z'),
        cnic: tech.cnic,
        contactNo: tech.contactNo,
        address: 'Pakistan (seed technician)',
      },
      update: { passwordHash: techPasswordHash },
    });

    await prisma.userRole.upsert({
      where: { userId_roleId: { userId: user.userId, roleId: techRole.roleId } },
      create: {
        userId: user.userId,
        roleId: techRole.roleId,
        assignedByUserId: adminUser.userId,
      },
      update: {},
    });

    const employee = await prisma.employee.upsert({
      where: { cnic: tech.cnic },
      create: {
        userId: user.userId,
        emailId: tech.emailId,
        primaryMobileNo: tech.contactNo,
        cnic: tech.cnic,
        designation: 'Technician',
        isActive: true,
      },
      update: {
        userId: user.userId,
        emailId: tech.emailId,
        designation: 'Technician',
        isActive: true,
      },
    });

    const zone = await prisma.zone.findFirstOrThrow({
      where: { zoneName: tech.zoneName, officeId: tech.officeId },
    });

    await prisma.zoneEmployee.upsert({
      where: { zoneId_employeeId: { zoneId: zone.zoneId, employeeId: employee.employeeId } },
      create: { zoneId: zone.zoneId, employeeId: employee.employeeId },
      update: {},
    });
  }

  const jazzSim = await prisma.sim.findUniqueOrThrow({ where: { simName: 'Jazz 4G IoT' } });
  const jazzItem = await prisma.invItem.findUniqueOrThrow({ where: { sku: 'SIM-JAZZ-IOT-001' } });
  await prisma.sim.update({ where: { simId: jazzSim.simId }, data: { invItemId: jazzItem.itemId } });

  const relayAccessory = await prisma.accessory.findUniqueOrThrow({ where: { accessoryName: 'Relay (12V)' } });
  const relayItem = await prisma.invItem.findUniqueOrThrow({ where: { sku: 'ACC-RELAY-12V-001' } });
  await prisma.accessory.update({
    where: { accessoryId: relayAccessory.accessoryId },
    data: { invItemId: relayItem.itemId },
  });

  const fuelAccessory = await prisma.accessory.findUniqueOrThrow({
    where: { accessoryName: 'Fuel Sensor (Capacitive)' },
  });
  const fuelItem = await prisma.invItem.findUniqueOrThrow({ where: { sku: 'SENS-FUEL-CAP-001' } });
  await prisma.accessory.update({
    where: { accessoryId: fuelAccessory.accessoryId },
    data: { invItemId: fuelItem.itemId },
  });

  const wiringAccessory = await prisma.accessory.findUniqueOrThrow({ where: { accessoryName: 'Wiring Harness' } });
  const wiringItem = await prisma.invItem.upsert({
    where: { sku: 'ACC-WIRING-001' },
    create: {
      sku: 'ACC-WIRING-001',
      itemName: 'Wiring Harness',
      categoryId: (await prisma.invCategory.findUniqueOrThrow({ where: { categoryName: 'Accessories' } })).categoryId,
      subCategoryId: (await prisma.invSubCategory.findFirstOrThrow({
        where: { subCategoryName: 'Wiring & Relays' },
      })).subCategoryId,
      groupId: (await prisma.invGroup.findUniqueOrThrow({ where: { groupName: 'Install Accessories' } })).groupId,
      uom: 'pcs',
      reorderLevel: 20,
      isActive: true,
    },
    update: { isActive: true },
  });
  await prisma.accessory.update({
    where: { accessoryId: wiringAccessory.accessoryId },
    data: { invItemId: wiringItem.itemId },
  });

  const immobilizerAccessory = await prisma.accessory.findUniqueOrThrow({
    where: { accessoryName: 'Immobilizer Switch' },
  });
  const immobilizerItem = await prisma.invItem.upsert({
    where: { sku: 'ACC-IMMOB-001' },
    create: {
      sku: 'ACC-IMMOB-001',
      itemName: 'Immobilizer Switch',
      categoryId: (await prisma.invCategory.findUniqueOrThrow({ where: { categoryName: 'Accessories' } })).categoryId,
      subCategoryId: (await prisma.invSubCategory.findFirstOrThrow({
        where: { subCategoryName: 'Wiring & Relays' },
      })).subCategoryId,
      groupId: (await prisma.invGroup.findUniqueOrThrow({ where: { groupName: 'Install Accessories' } })).groupId,
      uom: 'pcs',
      reorderLevel: 15,
      isActive: true,
    },
    update: { isActive: true },
  });
  await prisma.accessory.update({
    where: { accessoryId: immobilizerAccessory.accessoryId },
    data: { invItemId: immobilizerItem.itemId },
  });

  const karachiStore = await prisma.invStore.findUniqueOrThrow({ where: { storeName: 'Karachi Warehouse' } });
  for (const stockItem of [jazzItem, relayItem, fuelItem, wiringItem, immobilizerItem]) {
    const existingOpening = await prisma.invStockLedger.count({
      where: {
        itemId: stockItem.itemId,
        storeId: karachiStore.storeId,
        referenceType: 'SEED',
      },
    });
    if (existingOpening > 0) continue;
    await prisma.invStockLedger.create({
      data: {
        movementType: 'GRN_IN',
        itemId: stockItem.itemId,
        storeId: karachiStore.storeId,
        qtyIn: 25,
        qtyOut: 0,
        referenceType: 'SEED',
        referenceId: stockItem.itemId,
        remarks: 'Accessory/SIM opening stock (seed)',
      },
    });
  }

  console.log('Seeded technicians, zone-employee links, and catalog→inventory mappings.');
}

async function main() {
  const adminPasswordHash = await argon2.hash(ADMIN_PASSWORD);

  for (const p of PORTAL_PERMISSION_DEFS) {
    await prisma.permission.upsert({
      where: { permissionCode: p.code },
      create: { permissionCode: p.code, description: p.description, isActive: true },
      update: { description: p.description, isActive: true },
    });
  }

  const role = await prisma.role.upsert({
    where: { roleName: ADMIN_ROLE },
    create: { roleName: ADMIN_ROLE, description: 'Full portal access (seed)', isActive: true },
    update: { isActive: true },
  });

  // Ensure System Administrator always has every permission in DB (including future/manual additions).
  const permissions = await prisma.permission.findMany();

  for (const perm of permissions) {
    await prisma.rolePermission.upsert({
      where: {
        roleId_permissionId: { roleId: role.roleId, permissionId: perm.permissionId },
      },
      create: { roleId: role.roleId, permissionId: perm.permissionId },
      update: {},
    });
  }

  const adminUser = await prisma.appUser.upsert({
    where: { email: ADMIN_EMAIL },
    create: {
      email: ADMIN_EMAIL,
      passwordHash: adminPasswordHash,
      dob: new Date('1990-01-01T00:00:00.000Z'),
      cnic: '42201-0000000-1',
      contactNo: '+920000000000',
      address: 'System Seed User',
    },
    update: {
      passwordHash: adminPasswordHash,
    },
  });

  await prisma.userRole.upsert({
    where: {
      userId_roleId: {
        userId: adminUser.userId,
        roleId: role.roleId,
      },
    },
    create: {
      userId: adminUser.userId,
      roleId: role.roleId,
      assignedByUserId: adminUser.userId,
    },
    update: {},
  });

  console.log(`Linked ${permissions.length} total permissions to role "${ADMIN_ROLE}" (roleId=${role.roleId}).`);
  console.log(`Ensured admin user "${ADMIN_EMAIL}" exists and is assigned "${ADMIN_ROLE}".`);

  await seedPakistanMockCatalog();
  console.log('Seeded Pakistan mock catalog (products/devices/banks/inventory lookups).');
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
