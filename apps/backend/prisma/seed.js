"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const client_1 = require("@prisma/client");
const bcrypt_1 = __importDefault(require("bcrypt"));
const prisma = new client_1.PrismaClient();
const BCRYPT_ROUNDS = 12;
async function main() {
    console.log('🌱 Seeding PDM database...\n');
    // ─── Organisations ──────────────────────────────────────────────────────────
    const nationalGrid = await prisma.organisation.upsert({
        where: { id: '00000000-0000-0000-0000-000000000001' },
        update: {},
        create: {
            id: '00000000-0000-0000-0000-000000000001',
            name: 'National Grid',
            type: client_1.OrgType.Utility,
        },
    });
    const compileCraft = await prisma.organisation.upsert({
        where: { id: '00000000-0000-0000-0000-000000000002' },
        update: {},
        create: {
            id: '00000000-0000-0000-0000-000000000002',
            name: 'Compile Craft',
            type: client_1.OrgType.Vendor,
        },
    });
    console.log(`✅ Organisations: ${nationalGrid.name}, ${compileCraft.name}`);
    // ─── Roles ──────────────────────────────────────────────────────────────────
    const vendorGF = await prisma.role.upsert({
        where: { id: '00000000-0000-0000-0001-000000000001' },
        update: {},
        create: {
            id: '00000000-0000-0000-0001-000000000001',
            name: 'Vendor GF',
            type: client_1.RoleType.Vendor,
            permissions: ['slips:read', 'slips:create', 'slips:update'],
        },
    });
    const vendorBilling = await prisma.role.upsert({
        where: { id: '00000000-0000-0000-0001-000000000002' },
        update: {},
        create: {
            id: '00000000-0000-0000-0001-000000000002',
            name: 'Vendor Billing',
            type: client_1.RoleType.Vendor,
            permissions: ['invoices:read', 'invoices:create', 'invoices:update'],
        },
    });
    const vendorSuperAdmin = await prisma.role.upsert({
        where: { id: '00000000-0000-0000-0001-000000000003' },
        update: {},
        create: {
            id: '00000000-0000-0000-0001-000000000003',
            name: 'Vendor Super Admin',
            type: client_1.RoleType.Vendor,
            permissions: ['slips:*', 'invoices:*', 'users:*'],
        },
    });
    const ngArborist = await prisma.role.upsert({
        where: { id: '00000000-0000-0000-0001-000000000004' },
        update: {},
        create: {
            id: '00000000-0000-0000-0001-000000000004',
            name: 'NG Arborist',
            type: client_1.RoleType.Utility,
            permissions: ['slips:read', 'slips:transition:billable'],
        },
    });
    const ngDetailAdmin = await prisma.role.upsert({
        where: { id: '00000000-0000-0000-0001-000000000005' },
        update: {},
        create: {
            id: '00000000-0000-0000-0001-000000000005',
            name: 'NG Detail Admin',
            type: client_1.RoleType.Utility,
            permissions: ['invoices:read', 'invoices:reconcile'],
        },
    });
    const ngSuperAdmin = await prisma.role.upsert({
        where: { id: '00000000-0000-0000-0001-000000000006' },
        update: {},
        create: {
            id: '00000000-0000-0000-0001-000000000006',
            name: 'NG Super Admin',
            type: client_1.RoleType.Utility,
            permissions: ['*'],
        },
    });
    console.log(`✅ Roles: ${[vendorGF, vendorBilling, vendorSuperAdmin, ngArborist, ngDetailAdmin, ngSuperAdmin].map(r => r.name).join(', ')}`);
    // ─── Users ──────────────────────────────────────────────────────────────────
    const passwordHash = await bcrypt_1.default.hash('Password123!', BCRYPT_ROUNDS);
    const usersData = [
        {
            id: '00000000-0000-0000-0002-000000000001',
            name: 'Vendor GF User',
            email: 'vendor.gf@pdm.com',
            phone: '+1-555-0101',
            passwordHash,
            organisationId: compileCraft.id,
            roleId: vendorGF.id,
        },
        {
            id: '00000000-0000-0000-0002-000000000002',
            name: 'Vendor Billing User',
            email: 'vendor.billing@pdm.com',
            phone: '+1-555-0102',
            passwordHash,
            organisationId: compileCraft.id,
            roleId: vendorBilling.id,
        },
        {
            id: '00000000-0000-0000-0002-000000000003',
            name: 'Vendor Super Admin',
            email: 'vendor.admin@pdm.com',
            phone: '+1-555-0103',
            passwordHash,
            organisationId: compileCraft.id,
            roleId: vendorSuperAdmin.id,
        },
        {
            id: '00000000-0000-0000-0002-000000000004',
            name: 'NG Arborist User',
            email: 'ng.arborist@pdm.com',
            phone: '+1-555-0201',
            passwordHash,
            organisationId: nationalGrid.id,
            roleId: ngArborist.id,
        },
        {
            id: '00000000-0000-0000-0002-000000000005',
            name: 'NG Detail Admin',
            email: 'ng.admin@pdm.com',
            phone: '+1-555-0202',
            passwordHash,
            organisationId: nationalGrid.id,
            roleId: ngDetailAdmin.id,
        },
        {
            id: '00000000-0000-0000-0002-000000000006',
            name: 'NG Super Admin',
            email: 'ng.superadmin@pdm.com',
            phone: '+1-555-0203',
            passwordHash,
            organisationId: nationalGrid.id,
            roleId: ngSuperAdmin.id,
        },
    ];
    for (const userData of usersData) {
        await prisma.user.upsert({
            where: { email: userData.email },
            update: {},
            create: userData,
        });
    }
    console.log(`✅ Users: ${usersData.map(u => u.email).join(', ')}`);
    console.log('\n🎉 Seeding complete!');
    console.log('\n📋 All users password: Password123!');
}
main()
    .then(async () => {
    await prisma.$disconnect();
})
    .catch(async (e) => {
    console.error('❌ Seed error:', e);
    await prisma.$disconnect();
    process.exit(1);
});
//# sourceMappingURL=seed.js.map