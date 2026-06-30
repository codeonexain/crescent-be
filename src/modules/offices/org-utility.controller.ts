import { Controller, Get, Param, ParseIntPipe, Query, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiNotFoundResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { JWT_AUTH_BEARER } from '../../swagger/openapi-document.builder';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { OrgSetupGuard } from '../rbac/org-setup.guard';
import { OrgUtilityService } from './org-utility.service';

@ApiTags('Organization Utility')
@ApiBearerAuth(JWT_AUTH_BEARER)
@Controller('api/v1/org')
@UseGuards(JwtAuthGuard, OrgSetupGuard)
export class OrgUtilityController {
  constructor(private readonly orgUtility: OrgUtilityService) {}

  @Get('dropdowns')
  @ApiOperation({ summary: 'Organization setup dropdowns (offices, zones, catalog, stores, etc.)' })
  @ApiQuery({ name: 'resources', required: false, type: String })
  @ApiQuery({ name: 'officeId', required: false, type: Number })
  dropdowns(@Query('resources') resources?: string, @Query('officeId') officeId?: string) {
    const parsedOfficeId = officeId ? parseInt(officeId, 10) : undefined;
    return this.orgUtility.dropdowns(
      resources,
      Number.isFinite(parsedOfficeId as number) ? parsedOfficeId : undefined,
    );
  }

  @Get('zones/:zoneId/technicians')
  @ApiOperation({ summary: 'List technicians assigned to a zone' })
  @ApiParam({ name: 'zoneId', type: Number })
  @ApiNotFoundResponse({ description: 'Zone not found' })
  techniciansByZone(@Param('zoneId', ParseIntPipe) zoneId: number) {
    return this.orgUtility.findTechniciansByZone(zoneId);
  }
}
