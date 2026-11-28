import { IsBoolean, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength } from 'class-validator';

const DECIMAL_PATTERN = /^\d+(\.\d{1,3})?$/;
const PRICE_PATTERN = /^\d+(\.\d{1,2})?$/;

export class CreateOfftakerSaleDto {
  @IsUUID('4', { message: 'unitId harus UUID valid.' })
  unitId: string;

  @IsUUID('4', { message: 'categoryId harus UUID valid.' })
  categoryId: string;

  @IsString()
  @MinLength(2, { message: 'Nama off-taker minimal 2 karakter.' })
  @MaxLength(150, { message: 'Nama off-taker maksimal 150 karakter.' })
  offtakerName: string;

  @Matches(DECIMAL_PATTERN, { message: 'Berat jual harus angka positif (maksimal 3 desimal).' })
  weightKg: string;

  @Matches(PRICE_PATTERN, { message: 'Harga jual per kg harus angka positif (maksimal 2 desimal).' })
  sellPricePerKg: string;

  @IsOptional()
  @IsString()
  @MaxLength(500, { message: 'Catatan maksimal 500 karakter.' })
  notes?: string;

  @IsOptional()
  @IsBoolean()
  isSimulated?: boolean;

  @IsString()
  @MinLength(8, { message: 'Kunci idempotensi wajib diisi.' })
  @MaxLength(100)
  idempotencyKey: string;
}
