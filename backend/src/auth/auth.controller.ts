import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { AuthUserDto } from './dto/auth-user.dto';
import { LoginResponseDto } from './dto/login-response.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { GoogleLoginDto } from './dto/google-login.dto';
import { CurrentUser } from './decorators/current-user.decorator';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { User } from '../users/user.entity';
import { UserRole } from '../users/user-role.enum';
import { Roles } from './decorators/roles.decorator';
import { RolesGuard } from './guards/roles.guard';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  // Plus strict que la limite générale : 10 créations de compte par minute et par IP
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('register')
  @ApiOperation({ summary: 'Créer un compte' })
  @ApiCreatedResponse({ type: AuthUserDto })
  @ApiBadRequestResponse({ description: 'Données invalides' })
  @ApiConflictResponse({ description: 'Email déjà utilisé' })
  @ApiTooManyRequestsResponse({ description: 'Trop de requêtes, réessayez plus tard' })
  async register(@Body() dto: RegisterDto): Promise<AuthUserDto> {
    return this.authService.register(dto);
  }

  // Contre le bourrage de mots de passe : 10 tentatives par minute et par IP
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Se connecter et obtenir un JWT' })
  @ApiOkResponse({ type: LoginResponseDto })
  @ApiBadRequestResponse({ description: 'Données invalides' })
  @ApiUnauthorizedResponse({ description: 'Email ou mot de passe incorrect' })
  @ApiTooManyRequestsResponse({ description: 'Trop de tentatives, réessayez plus tard' })
  async login(@Body() dto: LoginDto): Promise<LoginResponseDto> {
    return this.authService.login(dto);
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('google')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Se connecter avec un jeton Google' })
  @ApiOkResponse({ type: LoginResponseDto })
  @ApiBadRequestResponse({ description: 'DonnÃ©es invalides' })
  @ApiUnauthorizedResponse({ description: 'Jeton Google invalide' })
  @ApiConflictResponse({ description: 'Un compte existe déjà pour cet email' })
  @ApiServiceUnavailableResponse({ description: 'Google Sign-In is not configured' })
  async googleLogin(@Body() dto: GoogleLoginDto): Promise<LoginResponseDto> {
    return this.authService.signInWithGoogle(dto);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Profil de l’utilisateur connecté' })
  @ApiOkResponse({ type: AuthUserDto })
  @ApiUnauthorizedResponse({ description: 'Token manquant, invalide ou expiré' })
  me(@CurrentUser() user: User): AuthUserDto {
    return this.authService.getProfile(user);
  }

  @Get('merchant-check')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.MERCHANT)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Test des rôles : réservé aux commerçants' })
  @ApiOkResponse({ description: 'Accès accordé' })
  @ApiUnauthorizedResponse({ description: 'Token manquant ou invalide' })
  @ApiForbiddenResponse({ description: 'Rôle non autorisé' })
  merchantCheck(@CurrentUser() user: User): { message: string } {
    return { message: `Bonjour ${user.fullName}, vous êtes bien un commerçant` };
  }
}
