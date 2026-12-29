import { PartialType } from '@nestjs/swagger';
import { ProductCondition } from '@rently/shared';
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, ArrayNotEmpty, IsArray, IsBoolean, IsEnum, IsIn, IsInt, IsMongoId, IsNumber, IsOptional, IsString, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { IsDay, PageQuery } from '../../common/http';

const MAX_PRICE = 10_000_000;

export class RatesDto {
  @IsOptional() @IsInt() @Min(1) @Max(MAX_PRICE) hourly?: number | null;
  @IsInt() @Min(1) @Max(MAX_PRICE) daily: number;
  @IsOptional() @IsInt() @Min(1) @Max(MAX_PRICE) weekly?: number | null;
  @IsOptional() @IsInt() @Min(1) @Max(MAX_PRICE) monthly?: number | null;
}
export class CreateProductDto {
  @IsString() @MinLength(4) @MaxLength(120) name: string;
  @IsString() @MinLength(20) @MaxLength(4000) description: string;
  @IsMongoId() category: string;
  @IsOptional() @IsString() @MaxLength(60) brand?: string;
  @IsOptional() @IsString() @MaxLength(60) model?: string;
  @IsEnum(ProductCondition) condition: ProductCondition;
  /** Uploaded media ids. When editing, existing image URLs may be sent back to keep them. */
  @IsArray() @ArrayMaxSize(10) @IsString({ each: true }) images: string[];
  /** Uploaded media id, the existing URL, or null to remove */
  @IsOptional() @IsString() video?: string | null;
  /** Private: only you and administrators can see it */
  @IsOptional() @IsString() @MaxLength(80) serialNumber?: string;
  @IsString() @MinLength(2) @MaxLength(60) city: string;
  @IsOptional() @IsString() @MaxLength(80) area?: string;
  @ValidateNested() @Type(() => RatesDto) rates: RatesDto;
  @IsInt() @Min(0) @Max(MAX_PRICE) deposit: number;
  @IsInt() @Min(1) @Max(365) minDays: number;
  @IsInt() @Min(1) @Max(365) maxDays: number;
  @IsBoolean() pickup: boolean;
  @IsBoolean() delivery: boolean;
  @IsOptional() @IsInt() @Min(0) @Max(100_000) deliveryFee?: number;
  @IsOptional() @IsString() @MaxLength(2000) terms?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(30) @IsString({ each: true }) @MaxLength(80, { each: true }) accessories?: string[];
  @IsOptional() @IsBoolean() requiresEnhancedKyc?: boolean;
}
export class UpdateProductDto extends PartialType(CreateProductDto) {}

export class BrowseQuery extends PageQuery {
  @IsOptional() @IsString() @MaxLength(100) q?: string;
  /** Category slug */
  @IsOptional() @IsString() category?: string;
  @IsOptional() @IsString() @MaxLength(60) city?: string;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) minPrice?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) maxPrice?: number;
  /** One or more conditions, comma separated */
  @IsOptional() @Transform(({ value }) => (typeof value === 'string' ? value.split(',').filter(Boolean) : value)) @IsEnum(ProductCondition, { each: true }) condition?: ProductCondition[];
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(5) minRating?: number;
  /** With `to`, keeps only products free for the whole range */
  @IsOptional() @IsDay() from?: string;
  @IsOptional() @IsDay() to?: string;
  @IsOptional() @IsIn(['newest', 'price_asc', 'price_desc', 'rating', 'popular']) sort?: string;
}
export class ProductDecisionDto {
  @IsIn(['approve', 'reject', 'suspend', 'reinstate']) action: 'approve' | 'reject' | 'suspend' | 'reinstate';
  @IsOptional() @IsString() @MaxLength(500) reason?: string;
}
export class BlockDatesDto {
  @IsArray() @ArrayNotEmpty() @ArrayMaxSize(366) @IsDay() dates: string[];
  @IsBoolean() blocked: boolean;
}
export class CategoryDto {
  @IsString() @MinLength(2) @MaxLength(50) name: string;
  @IsOptional() @IsString() @MaxLength(200) description?: string;
  @IsOptional() @IsBoolean() active?: boolean;
  @IsOptional() @IsInt() order?: number;
}
export class UpdateCategoryDto extends PartialType(CategoryDto) {}
