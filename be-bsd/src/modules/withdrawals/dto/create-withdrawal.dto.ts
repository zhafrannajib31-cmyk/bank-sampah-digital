import { IsIn, IsString, Matches, MaxLength, MinLength } from 'class-validator';

const AMOUNT_PATTERN = /^\d+(\.\d{1,2})?$/;

export class CreateWithdrawalDto {
  @IsString()
  @Matches(AMOUNT_PATTERN, { message: 'Nominal penarikan harus angka positif (maks 2 desimal).' })
  amount: string;

  @IsIn(['gopay', 'ovo', 'shopeepay', 'bank_transfer'], {
    message: 'Kanal pencairan harus gopay, ovo, shopeepay, atau bank_transfer.',
  })
  channel: 'gopay' | 'ovo' | 'shopeepay' | 'bank_transfer';

  @IsString()
  @MinLength(6, { message: 'Nomor akun/rekening minimal 6 karakter.' })
  @MaxLength(60, { message: 'Nomor akun/rekening maksimal 60 karakter.' })
  accountNumber: string;

  @IsString()
  @MinLength(2, { message: 'Nama pemilik akun minimal 2 karakter.' })
  @MaxLength(120, { message: 'Nama pemilik akun maksimal 120 karakter.' })
  accountName: string;

  @IsString()
  @MinLength(8, { message: 'Idempotency key wajib diisi.' })
  @MaxLength(100)
  idempotencyKey: string;
}
