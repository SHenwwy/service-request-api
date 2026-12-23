import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

export class LoginDto {
  @IsEmail()
  email!: string;

  // The upper bound keeps an attacker from making the server hash arbitrarily long input.
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  password!: string;
}
