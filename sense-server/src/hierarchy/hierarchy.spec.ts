import { describe, test } from 'node:test';
import * as assert from 'node:assert/strict';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { AlertScope, MeterType } from '@prisma/client';
import { BuildingsService } from '../buildings/buildings.service';
import { HierarchyService } from './hierarchy.service';
import { AlertsService } from '../alerts/alerts.service';

function createAssetCrudMockPrisma() {
  const buildings: Array<{
    id: string;
    orgId: string;
    name: string;
    address: string | null;
    latitude: number | null;
    longitude: number | null;
    totalArea: number | null;
  }> = [
    {
      id: 'b-1',
      orgId: 'org-1',
      name: 'Science Complex',
      address: 'North Quad',
      latitude: 23.77,
      longitude: 90.39,
      totalArea: 100000,
    },
    {
      id: 'b-other',
      orgId: 'org-2',
      name: 'Other Org Building',
      address: null,
      latitude: null,
      longitude: null,
      totalArea: null,
    },
  ];

  const floors: Array<{
    id: string;
    buildingId: string;
    name: string;
    level: number;
  }> = [{ id: 'f-1', buildingId: 'b-1', name: 'Ground Floor', level: 0 }];

  const departments: Array<{
    id: string;
    floorId: string;
    name: string;
    type: string | null;
  }> = [{ id: 'd-1', floorId: 'f-1', name: 'Server Room', type: 'SERVER_ROOM' }];

  const meters: Array<{
    id: string;
    departmentId: string;
    serialNumber: string;
    name: string;
    meterType: MeterType;
    unit: string;
    isActive: boolean;
    installedAt: Date;
  }> = [
    {
      id: 'm-1',
      departmentId: 'd-1',
      serialNumber: 'MTR-01',
      name: 'PDU #1',
      meterType: MeterType.EQUIPMENT,
      unit: 'kWh',
      isActive: true,
      installedAt: new Date('2026-01-01T00:00:00Z'),
    },
  ];

  const alertRules: Array<{
    id: string;
    orgId: string;
    name: string;
    scope: AlertScope;
    scopeId: string | null;
    metric: string;
    condition: string;
    threshold: number;
    isActive: boolean;
    createdAt: Date;
  }> = [
    {
      id: 'rule-1',
      orgId: 'org-1',
      name: 'Server Cap',
      scope: AlertScope.ORG,
      scopeId: null,
      metric: 'HOURLY_CONSUMPTION',
      condition: 'GREATER_THAN',
      threshold: 50,
      isActive: true,
      createdAt: new Date('2026-01-01T00:00:00Z'),
    },
  ];

  const getBuildingOrg = (buildingId: string) =>
    buildings.find((b) => b.id === buildingId)?.orgId;
  const getFloorOrg = (floorId: string) => {
    const f = floors.find((x) => x.id === floorId);
    return f ? getBuildingOrg(f.buildingId) : undefined;
  };
  const getDeptOrg = (deptId: string) => {
    const d = departments.find((x) => x.id === deptId);
    return d ? getFloorOrg(d.floorId) : undefined;
  };

  return {
    buildings,
    floors,
    departments,
    meters,
    alertRules,
    building: {
      findFirst: async ({ where }: { where: { id: string; orgId: string } }) =>
        buildings.find((b) => b.id === where.id && b.orgId === where.orgId) ||
        null,
      create: async ({ data }: { data: Omit<(typeof buildings)[number], 'id'> }) => {
        const created = { id: `b-${buildings.length + 1}`, ...data };
        buildings.push(created);
        return created;
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<(typeof buildings)[number]>;
      }) => {
        const idx = buildings.findIndex((b) => b.id === where.id);
        buildings[idx] = { ...buildings[idx], ...data };
        return buildings[idx];
      },
      delete: async ({ where }: { where: { id: string } }) => {
        const idx = buildings.findIndex((b) => b.id === where.id);
        return buildings.splice(idx, 1)[0];
      },
    },
    floor: {
      findFirst: async ({
        where,
      }: {
        where: { id: string; building: { orgId: string } };
      }) =>
        floors.find(
          (f) => f.id === where.id && getBuildingOrg(f.buildingId) === where.building.orgId,
        ) || null,
      create: async ({ data }: { data: Omit<(typeof floors)[number], 'id'> }) => {
        const created = { id: `f-${floors.length + 1}`, ...data };
        floors.push(created);
        return created;
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<(typeof floors)[number]>;
      }) => {
        const idx = floors.findIndex((f) => f.id === where.id);
        floors[idx] = { ...floors[idx], ...data };
        return floors[idx];
      },
      delete: async ({ where }: { where: { id: string } }) => {
        const idx = floors.findIndex((f) => f.id === where.id);
        return floors.splice(idx, 1)[0];
      },
    },
    department: {
      findFirst: async ({
        where,
      }: {
        where: { id: string; floor: { building: { orgId: string } } };
      }) =>
        departments.find(
          (d) =>
            d.id === where.id &&
            getFloorOrg(d.floorId) === where.floor.building.orgId,
        ) || null,
      create: async ({ data }: { data: Omit<(typeof departments)[number], 'id'> }) => {
        const created = { id: `d-${departments.length + 1}`, ...data };
        departments.push(created);
        return created;
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<(typeof departments)[number]>;
      }) => {
        const idx = departments.findIndex((d) => d.id === where.id);
        departments[idx] = { ...departments[idx], ...data };
        return departments[idx];
      },
      delete: async ({ where }: { where: { id: string } }) => {
        const idx = departments.findIndex((d) => d.id === where.id);
        return departments.splice(idx, 1)[0];
      },
    },
    meter: {
      findFirst: async ({
        where,
      }: {
        where: { id: string; department: { floor: { building: { orgId: string } } } };
      }) =>
        meters.find(
          (m) =>
            m.id === where.id &&
            getDeptOrg(m.departmentId) === where.department.floor.building.orgId,
        ) || null,
      findUnique: async ({ where }: { where: { serialNumber: string } }) =>
        meters.find((m) => m.serialNumber === where.serialNumber) || null,
      create: async ({
        data,
      }: {
        data: Omit<(typeof meters)[number], 'id' | 'installedAt'>;
      }) => {
        const created = {
          id: `m-${meters.length + 1}`,
          installedAt: new Date(),
          ...data,
        };
        meters.push(created);
        return created;
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<(typeof meters)[number]>;
      }) => {
        const idx = meters.findIndex((m) => m.id === where.id);
        meters[idx] = { ...meters[idx], ...data };
        return meters[idx];
      },
      delete: async ({ where }: { where: { id: string } }) => {
        const idx = meters.findIndex((m) => m.id === where.id);
        return meters.splice(idx, 1)[0];
      },
    },
    alertRule: {
      findFirst: async ({ where }: { where: { id: string; orgId: string } }) =>
        alertRules.find((r) => r.id === where.id && r.orgId === where.orgId) ||
        null,
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<(typeof alertRules)[number]>;
      }) => {
        const idx = alertRules.findIndex((r) => r.id === where.id);
        alertRules[idx] = { ...alertRules[idx], ...data };
        return alertRules[idx];
      },
      delete: async ({ where }: { where: { id: string } }) => {
        const idx = alertRules.findIndex((r) => r.id === where.id);
        return alertRules.splice(idx, 1)[0];
      },
    },
  };
}

describe('BuildingsService CRUD', () => {
  test('creates, updates, and deletes buildings with org isolation', async () => {
    const prisma = createAssetCrudMockPrisma();
    const service = new BuildingsService(prisma as never);

    const created = await service.create('org-1', {
      name: 'Engineering Tower',
      totalArea: 85000,
    });
    assert.equal(created.name, 'Engineering Tower');
    assert.equal(created.orgId, 'org-1');

    const updated = await service.update(created.id, 'org-1', {
      name: 'Engineering & AI Tower',
    });
    assert.equal(updated.name, 'Engineering & AI Tower');

    await assert.rejects(
      () => service.update('b-other', 'org-1', { name: 'Hack' }),
      NotFoundException,
    );

    const removed = await service.remove(created.id, 'org-1');
    assert.deepEqual(removed, { deleted: true, id: created.id });
  });
});

describe('HierarchyService Floor, Department & Meter CRUD', () => {
  test('manages floors, departments, and meters with org checks and unique serial enforcement', async () => {
    const prisma = createAssetCrudMockPrisma();
    const service = new HierarchyService(prisma as never);

    await assert.rejects(
      () =>
        service.createFloor('org-1', {
          buildingId: 'b-other',
          name: 'Blocked Floor',
          level: 1,
        }),
      NotFoundException,
    );

    const floor = await service.createFloor('org-1', {
      buildingId: 'b-1',
      name: 'Level 2',
      level: 2,
    });
    const dept = await service.createDepartment('org-1', {
      floorId: floor.id,
      name: 'Robotics Lab',
      type: 'LAB',
    });

    await assert.rejects(
      () =>
        service.createMeter('org-1', {
          departmentId: dept.id,
          serialNumber: 'MTR-01', // duplicate
          name: 'Dup Meter',
        }),
      ConflictException,
    );

    const meter = await service.createMeter('org-1', {
      departmentId: dept.id,
      serialNumber: 'MTR-02',
      name: 'Chiller #2',
      meterType: MeterType.HVAC,
    });
    assert.equal(meter.serialNumber, 'MTR-02');

    const updatedMeter = await service.updateMeter(meter.id, 'org-1', {
      isActive: false,
    });
    assert.equal(updatedMeter.isActive, false);

    assert.deepEqual(await service.deleteMeter(meter.id, 'org-1'), {
      deleted: true,
      id: meter.id,
    });
    assert.deepEqual(await service.deleteDepartment(dept.id, 'org-1'), {
      deleted: true,
      id: dept.id,
    });
    assert.deepEqual(await service.deleteFloor(floor.id, 'org-1'), {
      deleted: true,
      id: floor.id,
    });
  });
});

describe('AlertsService rule update & delete', () => {
  test('toggles and deletes alert rules within org', async () => {
    const prisma = createAssetCrudMockPrisma();
    const service = new AlertsService(prisma as never);

    const paused = await service.updateRule('org-1', 'rule-1', {
      isActive: false,
      threshold: 75,
    });
    assert.equal(paused.isActive, false);
    assert.equal(paused.threshold, 75);

    await assert.rejects(
      () => service.deleteRule('org-2', 'rule-1'),
      NotFoundException,
    );

    const deleted = await service.deleteRule('org-1', 'rule-1');
    assert.deepEqual(deleted, { deleted: true, id: 'rule-1' });
  });
});
