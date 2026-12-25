import { IsOptional, IsString, IsInt, Min, Max, IsNumber, MaxLength } from 'class-validator';

export class RegisterProjectOnChainDto {
  @IsOptional()
  @IsString()
  @MaxLength(16)
  tokenSymbol?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  hydrobasinsId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  methodologyId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  baselineSpecCid?: string;

  @IsOptional()
  @IsInt()
  @Min(2020)
  @Max(2100)
  vintageYear?: number;

  @IsOptional()
  @IsNumber()
  @Min(1)
  annualCapM3?: number;
}
