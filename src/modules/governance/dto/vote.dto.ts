import { BadRequestException } from '@nestjs/common';
import { IsBoolean, IsIn, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class VoteDto {
  @IsOptional()
  @IsBoolean()
  approve?: boolean;

  @IsOptional()
  @IsIn(['for', 'against'])
  vote?: 'for' | 'against';
}

export class SubmitVoteDto {
  @IsString()
  @IsNotEmpty()
  signedXdr: string;

  @IsOptional()
  @IsBoolean()
  approve?: boolean;

  @IsOptional()
  @IsIn(['for', 'against'])
  vote?: 'for' | 'against';
}

export function resolveVoteApproval(dto: Pick<VoteDto, 'approve' | 'vote'>): boolean {
  if (typeof dto.approve === 'boolean') {
    return dto.approve;
  }
  if (dto.vote === 'for') {
    return true;
  }
  if (dto.vote === 'against') {
    return false;
  }
  throw new BadRequestException('Either approve (boolean) or vote ("for" | "against") is required');
}
