import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class GoogleLoginDto {
  @ApiProperty({ description: 'Google OpenID Connect ID token' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(8192)
  idToken: string;
}
