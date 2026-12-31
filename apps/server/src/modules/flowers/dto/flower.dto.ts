import {
  FlowerCareDifficulty,
  FlowerCategory,
  FlowerPlacement,
  PlantStatus,
} from '@florist/contracts';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateIf,
} from 'class-validator';

const trimString = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

const nullableTrimString = ({ value }: { value: unknown }): unknown => {
  if (value === null) {
    return null;
  }

  return typeof value === 'string' ? value.trim() : value;
};

const emptyStringToNull = ({ value }: { value: unknown }): unknown => (value === '' ? null : value);

export class CreateFlowerDto {
  @Transform(trimString)
  @IsString()
  @IsNotEmpty({ message: '填写昵称' })
  @MaxLength(20, { message: '昵称最多 20 字' })
  public nickname!: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(40, { message: '品种名最多 40 字' })
  public name?: string;

  @IsOptional()
  @IsEnum(FlowerCategory)
  public category?: FlowerCategory;

  @IsOptional()
  @IsEnum(FlowerPlacement)
  public placement?: FlowerPlacement;

  @IsOptional()
  @IsEnum(FlowerCareDifficulty)
  public careDifficulty?: FlowerCareDifficulty;

  @IsOptional()
  @IsISO8601({}, { message: '入手日期格式不正确' })
  public purchasedAt?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(200, { message: '备注最多 200 字' })
  public note?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(512)
  public coverUrl?: string;
}

export class UpdateFlowerDto {
  /** 不允许清空：传入时必须是非空 1–20 字。 */
  @ValidateIf((_object, value) => value !== undefined)
  @Transform(trimString)
  @IsString({ message: '昵称不能为空' })
  @IsNotEmpty({ message: '昵称不能为空' })
  @MaxLength(20, { message: '昵称最多 20 字' })
  public nickname?: string;

  @IsOptional()
  @Transform(nullableTrimString)
  @IsString()
  @MaxLength(40, { message: '品种名最多 40 字' })
  public name?: string | null;

  @IsOptional()
  @Transform(emptyStringToNull)
  @IsEnum(FlowerCategory)
  public category?: FlowerCategory | null;

  @IsOptional()
  @Transform(emptyStringToNull)
  @IsEnum(FlowerPlacement)
  public placement?: FlowerPlacement | null;

  @IsOptional()
  @Transform(emptyStringToNull)
  @IsEnum(FlowerCareDifficulty)
  public careDifficulty?: FlowerCareDifficulty | null;

  @IsOptional()
  @IsEnum(PlantStatus)
  public careStatus?: PlantStatus;

  @IsOptional()
  @IsISO8601({}, { message: '入手日期格式不正确' })
  public purchasedAt?: string | null;

  @IsOptional()
  @Transform(nullableTrimString)
  @IsString()
  @MaxLength(200, { message: '备注最多 200 字' })
  public note?: string | null;

  @IsOptional()
  @Transform(nullableTrimString)
  @IsString()
  @MaxLength(512)
  public coverUrl?: string | null;
}
