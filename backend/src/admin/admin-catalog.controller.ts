import { Controller, Get, Header, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { UserRole } from '../users/user-role.enum';
import { AdminCatalogService } from './admin-catalog.service';
import { ListAdminOffersDto, ListAdminShopsDto } from './dto/admin-catalog.dto';

@ApiTags('Admin')
@ApiBearerAuth()
@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class AdminCatalogController {
  constructor(private readonly catalogService: AdminCatalogService) {}

  @Get('shops')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Lister les commerces (admin)' })
  listShops(@Query() dto: ListAdminShopsDto) {
    return this.catalogService.listShops(dto);
  }

  @Get('offers')
  @ApiOperation({ summary: 'Lister les offres (admin)' })
  listOffers(@Query() dto: ListAdminOffersDto) {
    return this.catalogService.listOffers(dto);
  }
}
