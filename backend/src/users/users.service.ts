import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { compare, hash } from 'bcryptjs';
import { Repository } from 'typeorm';

import { AuthUserDto } from '../auth/dto/auth-user.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { User } from './user.entity';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
  ) {}

  // 1. Modifier son profil (nom, téléphone)
  async updateProfile(
    userId: string,
    dto: UpdateProfileDto,
  ): Promise<AuthUserDto> {
    const user = await this.findById(userId);

    if (dto.fullName !== undefined) {
      user.fullName = dto.fullName;
    }

    if (dto.phone !== undefined) {
      user.phone = dto.phone;
    }

    await this.usersRepository.save(user);

    return this.toAuthUser(user);
  }

  // 2. Changer son mot de passe
  async changePassword(
    userId: string,
    dto: ChangePasswordDto,
  ): Promise<void> {
    const user = await this.findById(userId);

    if (!user.passwordHash) {
      throw new BadRequestException('Mot de passe actuel incorrect');
    }

    const currentOk = await compare(dto.currentPassword, user.passwordHash);
    if (!currentOk) {
      throw new BadRequestException('Mot de passe actuel incorrect');
    }

    const sameAsCurrent = await compare(dto.newPassword, user.passwordHash);
    if (sameAsCurrent) {
      throw new BadRequestException(
        "Le nouveau mot de passe doit être différent de l'ancien",
      );
    }

    // Même méthode de hachage qu'à l'inscription (bcryptjs, 10 tours)
    const passwordHash = await hash(dto.newPassword, 10);
    await this.usersRepository.update(user.id, { passwordHash });
  }

  // --- Méthodes privées ---

  private async findById(id: string): Promise<User> {
    const user = await this.usersRepository.findOne({ where: { id } });

    if (!user) {
      throw new NotFoundException('Utilisateur introuvable');
    }

    return user;
  }

  private toAuthUser(user: User): AuthUserDto {
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      phone: user.phone,
      role: user.role,
      createdAt: user.createdAt.toISOString(),
    };
  }
}
