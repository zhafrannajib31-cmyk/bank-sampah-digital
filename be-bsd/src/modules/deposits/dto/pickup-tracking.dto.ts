import { IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';

const COORD_PATTERN = /^-?\d+(\.\d{1,6})?$/;

export class UpdatePickupTrackingDto {
  @IsIn(['menunggu_kurir', 'menuju_lokasi', 'tiba_di_lokasi', 'selesai_jemput'], {
    message: 'Status penjemputan tidak valid.',
  })
  status: 'menunggu_kurir' | 'menuju_lokasi' | 'tiba_di_lokasi' | 'selesai_jemput';

  @IsOptional()
  @IsString()
  @Matches(COORD_PATTERN, { message: 'Latitude tidak valid.' })
  latitude?: string;

  @IsOptional()
  @IsString()
  @Matches(COORD_PATTERN, { message: 'Longitude tidak valid.' })
  longitude?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(240)
  etaMinutes?: number;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}

export class VerifyQrDto {
  @IsString()
  @MaxLength(100)
  qrToken: string;
}
