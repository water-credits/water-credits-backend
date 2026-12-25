import { IsString, IsNumber, IsOptional, Min, MaxLength } from 'class-validator';

export class RetireCreditsDto {
  @IsString()
  projectId: string;

  @IsNumber()
  @Min(0.000001)
  amount: number;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  beneficiary?: string;

  @IsString()
  @MaxLength(255)
  purpose: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  metadataUri?: string;
}

export class SubmitRetirementDto {
  @IsString()
  retirementId: string;

  @IsString()
  signedXdr: string;
}
