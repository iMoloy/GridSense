import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { MeterType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateDepartmentDto, UpdateDepartmentDto } from './dto/department.dto';
import { CreateFloorDto, UpdateFloorDto } from './dto/floor.dto';
import { CreateMeterDto, UpdateMeterDto } from './dto/meter.dto';

@Injectable()
export class HierarchyService {
  constructor(private readonly prisma: PrismaService) {}

  async getCampusHierarchy(orgId: string) {
    const org = await this.prisma.organization.findUnique({
      where: { id: orgId },
      include: {
        buildings: {
          include: {
            floors: {
              orderBy: { level: 'asc' },
              include: {
                departments: {
                  include: {
                    meters: {
                      include: {
                        readings: {
                          orderBy: { timestamp: 'desc' },
                          take: 1,
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!org) {
      // Return campus baseline structure
      return {
        organization: {
          id: 'org-dhaka-campus',
          name: 'Dhaka Smart Campus',
          slug: 'dhaka-campus',
          industry: 'Higher Education & Research',
          ratePerKwh: 8.5,
          currency: 'BDT',
          createdAt: new Date().toISOString(),
        },
        totalBuildings: 0,
        totalFloors: 0,
        totalDepartments: 0,
        totalMeters: 0,
        totalLoadKw: 0,
        buildings: [],
      };
    }

    let totalFloors = 0;
    let totalDepartments = 0;
    let totalMeters = 0;
    let totalLoadKw = 0;

    const buildings = org.buildings.map((b) => {
      let buildingLoadKw = 0;
      totalFloors += b.floors.length;

      const floors = b.floors.map((floor) => {
        let floorLoadKw = 0;
        totalDepartments += floor.departments.length;

        const departments = floor.departments.map((dept) => {
          let deptLoadKw = 0;
          totalMeters += dept.meters.length;

          const meters = dept.meters.map((meter) => {
            const latest = meter.readings[0];
            const loadKw = latest ? latest.value : 35.0;
            deptLoadKw += loadKw;

            return {
              id: meter.id,
              departmentId: meter.departmentId,
              serialNumber: meter.serialNumber,
              name: meter.name,
              meterType: meter.meterType,
              unit: meter.unit,
              isActive: meter.isActive,
              installedAt: meter.installedAt.toISOString(),
              currentLoadKw: loadKw,
              dailyConsumptionKwh: loadKw * 24,
              status: loadKw > 85 ? 'SPIKE_WARNING' : 'ONLINE',
            };
          });

          floorLoadKw += deptLoadKw;

          return {
            id: dept.id,
            floorId: dept.floorId,
            name: dept.name,
            type: dept.type || 'COMMERCIAL',
            totalLoadKw: deptLoadKw,
            meters,
          };
        });

        buildingLoadKw += floorLoadKw;

        return {
          id: floor.id,
          buildingId: floor.buildingId,
          name: floor.name,
          level: floor.level,
          totalLoadKw: floorLoadKw,
          departments,
        };
      });

      totalLoadKw += buildingLoadKw;

      return {
        id: b.id,
        orgId: b.orgId,
        name: b.name,
        address: b.address,
        totalArea: b.totalArea,
        floorsCount: b.floors.length,
        metersCount: floors.reduce((acc, f) => acc + f.departments.reduce((dAcc, d) => dAcc + d.meters.length, 0), 0),
        totalLoadKw: buildingLoadKw,
        floors,
      };
    });

    return {
      organization: {
        id: org.id,
        name: org.name,
        slug: org.slug,
        industry: org.industry,
        ratePerKwh: org.ratePerKwh,
        currency: org.currency,
        createdAt: org.createdAt.toISOString(),
      },
      totalBuildings: buildings.length,
      totalFloors,
      totalDepartments,
      totalMeters,
      totalLoadKw,
      buildings,
    };
  }

  // ──────────────────────────────────────────────────────────────
  // Floor CRUD
  // ──────────────────────────────────────────────────────────────

  async createFloor(orgId: string, dto: CreateFloorDto) {
    const building = await this.prisma.building.findFirst({
      where: { id: dto.buildingId, orgId },
    });
    if (!building) {
      throw new NotFoundException(`Building with ID ${dto.buildingId} not found`);
    }

    return this.prisma.floor.create({
      data: {
        buildingId: building.id,
        name: dto.name.trim(),
        level: dto.level,
      },
    });
  }

  async updateFloor(id: string, orgId: string, dto: UpdateFloorDto) {
    const floor = await this.prisma.floor.findFirst({
      where: { id, building: { orgId } },
    });
    if (!floor) {
      throw new NotFoundException(`Floor with ID ${id} not found`);
    }

    return this.prisma.floor.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.level !== undefined ? { level: dto.level } : {}),
      },
    });
  }

  async deleteFloor(id: string, orgId: string) {
    const floor = await this.prisma.floor.findFirst({
      where: { id, building: { orgId } },
    });
    if (!floor) {
      throw new NotFoundException(`Floor with ID ${id} not found`);
    }

    await this.prisma.floor.delete({ where: { id } });
    return { deleted: true, id };
  }

  // ──────────────────────────────────────────────────────────────
  // Department CRUD
  // ──────────────────────────────────────────────────────────────

  async createDepartment(orgId: string, dto: CreateDepartmentDto) {
    const floor = await this.prisma.floor.findFirst({
      where: { id: dto.floorId, building: { orgId } },
    });
    if (!floor) {
      throw new NotFoundException(`Floor with ID ${dto.floorId} not found`);
    }

    return this.prisma.department.create({
      data: {
        floorId: floor.id,
        name: dto.name.trim(),
        type: dto.type?.trim() ?? null,
      },
    });
  }

  async updateDepartment(id: string, orgId: string, dto: UpdateDepartmentDto) {
    const dept = await this.prisma.department.findFirst({
      where: { id, floor: { building: { orgId } } },
    });
    if (!dept) {
      throw new NotFoundException(`Department with ID ${id} not found`);
    }

    return this.prisma.department.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.type !== undefined ? { type: dto.type.trim() } : {}),
      },
    });
  }

  async deleteDepartment(id: string, orgId: string) {
    const dept = await this.prisma.department.findFirst({
      where: { id, floor: { building: { orgId } } },
    });
    if (!dept) {
      throw new NotFoundException(`Department with ID ${id} not found`);
    }

    await this.prisma.department.delete({ where: { id } });
    return { deleted: true, id };
  }

  // ──────────────────────────────────────────────────────────────
  // Meter CRUD
  // ──────────────────────────────────────────────────────────────

  async findAllMeters(orgId: string, buildingId?: string, meterType?: MeterType) {
    const meters = await this.prisma.meter.findMany({
      where: {
        department: {
          floor: {
            building: {
              orgId,
              ...(buildingId ? { id: buildingId } : {}),
            },
          },
        },
        ...(meterType ? { meterType } : {}),
      },
      include: {
        department: {
          select: {
            id: true,
            name: true,
            floor: {
              select: {
                id: true,
                name: true,
                building: { select: { id: true, name: true } },
              },
            },
          },
        },
        readings: {
          orderBy: { timestamp: 'desc' },
          take: 1,
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    return meters.map((m) => ({
      id: m.id,
      departmentId: m.departmentId,
      serialNumber: m.serialNumber,
      name: m.name,
      meterType: m.meterType,
      unit: m.unit,
      isActive: m.isActive,
      installedAt: m.installedAt.toISOString(),
      departmentName: m.department.name,
      floorName: m.department.floor.name,
      buildingId: m.department.floor.building.id,
      buildingName: m.department.floor.building.name,
      lastReading: m.readings[0]?.value ?? null,
    }));
  }

  async findOneMeter(id: string, orgId: string) {
    const meter = await this.prisma.meter.findFirst({
      where: { id, department: { floor: { building: { orgId } } } },
      include: {
        department: {
          select: {
            id: true,
            name: true,
            floor: {
              select: {
                id: true,
                name: true,
                building: { select: { id: true, name: true } },
              },
            },
          },
        },
        readings: {
          orderBy: { timestamp: 'desc' },
          take: 24,
        },
      },
    });

    if (!meter) {
      throw new NotFoundException(`Meter with ID ${id} not found`);
    }

    return {
      id: meter.id,
      departmentId: meter.departmentId,
      serialNumber: meter.serialNumber,
      name: meter.name,
      meterType: meter.meterType,
      unit: meter.unit,
      isActive: meter.isActive,
      installedAt: meter.installedAt.toISOString(),
      departmentName: meter.department.name,
      floorName: meter.department.floor.name,
      buildingId: meter.department.floor.building.id,
      buildingName: meter.department.floor.building.name,
      recentReadings: meter.readings.map((r) => ({
        id: r.id,
        timestamp: r.timestamp.toISOString(),
        value: r.value,
        cost: r.cost,
        carbonKg: r.carbonKg,
      })),
    };
  }

  async createMeter(orgId: string, dto: CreateMeterDto) {
    const dept = await this.prisma.department.findFirst({
      where: { id: dto.departmentId, floor: { building: { orgId } } },
    });
    if (!dept) {
      throw new NotFoundException(`Department with ID ${dto.departmentId} not found`);
    }

    const serialNumber = dto.serialNumber.trim();
    const existingSerial = await this.prisma.meter.findUnique({
      where: { serialNumber },
    });
    if (existingSerial) {
      throw new ConflictException(`Meter serial '${serialNumber}' already exists`);
    }

    const created = await this.prisma.meter.create({
      data: {
        departmentId: dept.id,
        serialNumber,
        name: dto.name.trim(),
        meterType: dto.meterType ?? MeterType.MAIN_GRID,
        unit: dto.unit?.trim() || 'kWh',
        isActive: dto.isActive ?? true,
      },
    });

    return {
      ...created,
      installedAt: created.installedAt.toISOString(),
    };
  }

  async updateMeter(id: string, orgId: string, dto: UpdateMeterDto) {
    const existing = await this.prisma.meter.findFirst({
      where: { id, department: { floor: { building: { orgId } } } },
    });
    if (!existing) {
      throw new NotFoundException(`Meter with ID ${id} not found`);
    }

    if (dto.departmentId && dto.departmentId !== existing.departmentId) {
      const targetDept = await this.prisma.department.findFirst({
        where: { id: dto.departmentId, floor: { building: { orgId } } },
      });
      if (!targetDept) {
        throw new NotFoundException(
          `Target department with ID ${dto.departmentId} not found`,
        );
      }
    }

    const updated = await this.prisma.meter.update({
      where: { id },
      data: {
        ...(dto.departmentId !== undefined ? { departmentId: dto.departmentId } : {}),
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.meterType !== undefined ? { meterType: dto.meterType } : {}),
        ...(dto.unit !== undefined ? { unit: dto.unit.trim() } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });

    return {
      ...updated,
      installedAt: updated.installedAt.toISOString(),
    };
  }

  async deleteMeter(id: string, orgId: string) {
    const existing = await this.prisma.meter.findFirst({
      where: { id, department: { floor: { building: { orgId } } } },
    });
    if (!existing) {
      throw new NotFoundException(`Meter with ID ${id} not found`);
    }

    await this.prisma.meter.delete({ where: { id } });
    return { deleted: true, id };
  }
}
