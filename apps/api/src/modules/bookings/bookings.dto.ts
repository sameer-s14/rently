import { Fulfilment, RentalUnit } from '@rently/shared';
import { Type } from 'class-transformer';
import { IsBoolean, IsEnum, IsInt, IsMongoId, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { IsDay } from '../../common/http';

export class QuoteDto {
  @IsMongoId() product: string;
  /** @example 2026-02-10 */
  @IsDay() startDate: string;
  /** Last day of the rental, included. @example 2026-02-12 */
  @IsDay() endDate: string;
  @IsOptional() @IsEnum(RentalUnit) unit?: RentalUnit;
  /** For hourly rentals */
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(23) hours?: number;
  @IsEnum(Fulfilment) fulfilment: Fulfilment;
}
export class CreateBookingDto extends QuoteDto {
  @IsOptional() @IsString() @MaxLength(300) deliveryAddress?: string;
  @IsOptional() @IsString() @MaxLength(500) note?: string;
  /** Any unique string. Sending the same one twice returns the first booking. */
  @IsOptional() @IsString() @MaxLength(64) requestKey?: string;
}
export class DecisionDto {
  @IsBoolean() accept: boolean;
  @IsOptional() @IsString() @MaxLength(500) reason?: string;
}
export class CancelDto { @IsString() @MinLength(3) @MaxLength(500) reason: string }
export class ExtensionDto { @IsDay() newEndDate: string }
