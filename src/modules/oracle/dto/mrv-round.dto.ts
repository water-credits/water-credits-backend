import { IsInt, IsNumber, IsObject, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class OpenMrvRoundDto {
  @IsString()
  projectId: string;

  @IsInt()
  @Min(0)
  periodStart: number;

  @IsInt()
  @Min(1)
  periodEnd: number;

  @IsOptional()
  @IsString()
  @MaxLength(66)
  methodologyHashHex?: string;
}

export class CommitMrvRoundDto {
  @IsString()
  projectId: string;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  evidenceCid?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  periodSeconds?: number;

  @IsOptional()
  @IsObject()
  readings?: Record<string, unknown>;
}

export class RevealMrvRoundDto {
  @IsString()
  projectId: string;

  @IsOptional()
  @IsString()
  submissionId?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  nonce?: number;

  @IsOptional()
  @IsString()
  netAdditionalM3Stroops?: string;

  @IsOptional()
  @IsString()
  nitrogenRemovedG?: string;

  @IsOptional()
  @IsString()
  phosphorusRemovedG?: string;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  evidenceCid?: string;

  @IsOptional()
  @IsString()
  @MaxLength(66)
  saltHex?: string;
}

export class RoundProjectDto {
  @IsString()
  projectId: string;
}
