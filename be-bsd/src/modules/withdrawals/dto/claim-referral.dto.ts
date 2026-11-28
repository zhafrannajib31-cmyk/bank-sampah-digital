import { IsString, MaxLength, MinLength } from 'class-validator';

export class ClaimReferralDto {
  @IsString()
  @MinLength(4, { message: 'Kode referral minimal 4 karakter.' })
  @MaxLength(20, { message: 'Kode referral maksimal 20 karakter.' })
  referralCode: string;
}
