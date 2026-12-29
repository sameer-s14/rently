import { Transform } from 'class-transformer';
import { IsEmail, IsIn, IsNotEmpty, IsString, Matches, MaxLength, MinLength } from 'class-validator';

const lower = Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value));

export class RegisterDto {
  @IsString() @MinLength(2) @MaxLength(80) name: string;
  /** @example asha@example.com */
  @lower @IsEmail() email: string;
  /** At least 8 characters with a letter and a number */
  @IsString() @MaxLength(72) @Matches(/^(?=.*[A-Za-z])(?=.*\d).{8,}$/, { message: 'Use at least 8 characters, with a letter and a number' }) password: string;
}
export class LoginDto {
  @lower @IsEmail() email: string;
  @IsString() @IsNotEmpty() @MaxLength(72) password: string;
}
export class EmailDto { @lower @IsEmail() email: string }
export class TokenDto { @IsString() @IsNotEmpty() token: string }
export class ResetPasswordDto extends TokenDto {
  @IsString() @MaxLength(72) @Matches(/^(?=.*[A-Za-z])(?=.*\d).{8,}$/, { message: 'Use at least 8 characters, with a letter and a number' }) password: string;
}
export class GoogleDto { /** ID token from Google Identity Services */ @IsString() @IsNotEmpty() credential: string }
export class DemoLoginDto { @IsIn(['renter', 'owner', 'admin']) role: 'renter' | 'owner' | 'admin' }
