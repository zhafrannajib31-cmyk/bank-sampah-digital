import {
  IsString,
  IsArray,
  ValidateNested,
  IsUUID,
  Matches,
  IsOptional,
  IsIn,
  IsDateString,
  MaxLength,
} from 'class-validator';
import { Type } from 'class-transformer';

const WEIGHT_PATTERN = /^\d+(\.\d{1,3})?$/;
const COORD_PATTERN = /^-?\d+(\.\d{1,6})?$/;

export class CreateDepositItemDto {
  @IsString()
  categoryId: string;

  @IsString()
  @Matches(WEIGHT_PATTERN, { message: 'Estimasi berat harus angka positif (maks 3 desimal)' })
  estimatedWeight: string;

  @IsOptional()
  @IsString()
  @Matches(WEIGHT_PATTERN, { message: 'Berat aktual harus angka positif (maks 3 desimal)' })
  actualWeight?: string;
}

export class CreateDepositDto {
  @IsString()
  @IsUUID('4', { message: 'unitId harus UUID valid' })
  unitId: string;

  @IsOptional()
  @IsIn(['dropoff', 'pickup'], { message: 'Metode setor harus dropoff atau pickup' })
  depositMethod?: 'dropoff' | 'pickup';

  @IsOptional()
  @IsString()
  @MaxLength(500, { message: 'Alamat penjemputan maksimal 500 karakter' })
  pickupAddress?: string;

  @IsOptional()
  @IsString()
  @Matches(COORD_PATTERN, { message: 'Latitude tidak valid' })
  pickupLatitude?: string;

  @IsOptional()
  @IsString()
  @Matches(COORD_PATTERN, { message: 'Longitude tidak valid' })
  pickupLongitude?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300, { message: 'Catatan penjemputan maksimal 300 karakter' })
  pickupNotes?: string;

  @IsOptional()
  @IsDateString({}, { message: 'Jadwal penjemputan harus format ISO 8601 yang valid' })
  scheduledPickupAt?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500, { message: 'Catatan maksimal 500 karakter' })
  notes?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateDepositItemDto)
  items: CreateDepositItemDto[];
}
