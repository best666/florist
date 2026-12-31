import { Transform } from 'class-transformer';
import { IsString, Length } from 'class-validator';

const trimString = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class WechatLoginDto {
  @Transform(trimString)
  @IsString()
  @Length(1, 128)
  public code!: string;
}

export class ScanConfirmDto {
  @Transform(trimString)
  @IsString()
  @Length(1, 64)
  public scene!: string;

  @Transform(trimString)
  @IsString()
  @Length(1, 128)
  public code!: string;
}
