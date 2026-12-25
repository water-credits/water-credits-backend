import { Controller, Get, Post, Param, Body, Query, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { CreditsService } from './credits.service';
import { RetireCreditsDto, SubmitRetirementDto } from './dto/retire-credits.dto';
import { CreditQueryDto } from './dto/credit-query.dto';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { Retirement } from './entities/retirement.entity';
import { PaginatedResponseDto } from '../../common/dto/api-response.dto';

@ApiTags('credits')
@ApiBearerAuth()
@Controller('credits')
export class CreditsController {
  constructor(private readonly creditsService: CreditsService) {}

  @Get()
  @ApiOperation({ summary: 'Get a global credit overview' })
  async getCreditOverview() {
    return this.creditsService.getCreditOverview();
  }

  @Get('projects/:projectId')
  @ApiOperation({ summary: 'Get credit details for a project' })
  async getProjectCredits(@Param('projectId') projectId: string) {
    return this.creditsService.getProjectCredits(projectId);
  }

  @Get('portfolio')
  @ApiOperation({ summary: 'Get the current user credit portfolio' })
  async getPortfolio(@CurrentUser('id') userId: string) {
    return this.creditsService.getPortfolio(userId);
  }

  @Post('retire/prepare')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Prepare an unsigned non-custodial SEP-41 retire() XDR for wallet signing',
  })
  async prepareRetirement(@CurrentUser('id') userId: string, @Body() dto: RetireCreditsDto) {
    return this.creditsService.prepareRetirement(userId, dto);
  }

  @Post('retire/submit')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Submit a wallet-signed retirement XDR and finalize the Stewardship Certificate',
  })
  async submitRetirement(
    @CurrentUser('id') userId: string,
    @Body() dto: SubmitRetirementDto,
  ): Promise<Retirement> {
    return this.creditsService.submitSignedRetirement(userId, dto);
  }

  @Post('retire')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Initiate a credit retirement (legacy queued flow)' })
  async retire(
    @CurrentUser('id') userId: string,
    @Body() dto: RetireCreditsDto,
  ): Promise<Retirement> {
    return this.creditsService.retire(userId, dto);
  }

  @Get('retirements')
  @ApiOperation({ summary: 'List the current user retirement history (paginated)' })
  async getRetirements(
    @CurrentUser('id') userId: string,
    @Query() query: CreditQueryDto,
  ): Promise<PaginatedResponseDto<Retirement>> {
    const result = await this.creditsService.getRetirements(userId, query);
    return PaginatedResponseDto.fromList(result);
  }

  @Get('retirements/:id/certificate')
  @ApiOperation({ summary: 'Get a retirement certificate' })
  async getCertificate(
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
  ): Promise<Retirement> {
    return this.creditsService.getCertificate(id, userId);
  }

  @Get('certificates/:id/verify')
  @Public()
  @ApiOperation({
    summary: 'Publicly verify an immutable on-chain Water Stewardship Certificate',
  })
  async verifyCertificate(@Param('id') id: string) {
    return this.creditsService.verifyCertificate(id);
  }

  @Get('total-retired')
  @Public()
  @ApiOperation({ summary: 'Get the total number of retired credits' })
  async getTotalRetired(): Promise<{ total: number }> {
    const total = await this.creditsService.getTotalRetired();
    return { total };
  }
}
