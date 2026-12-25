import {
  Controller,
  Get,
  Post,
  Body,
  Query,
  Param,
  HttpCode,
  HttpStatus,
  ParseIntPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { OracleService, AggregatedReading } from './oracle.service';
import { OracleQueryDto } from './dto/oracle-query.dto';
import { TriggerSubmissionDto } from './dto/trigger-submission.dto';
import {
  CommitMrvRoundDto,
  OpenMrvRoundDto,
  RevealMrvRoundDto,
  RoundProjectDto,
} from './dto/mrv-round.dto';
import { Roles } from '../../common/decorators/roles.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { UserRole } from '../users/entities/user.entity';
import { OracleSubmission } from './entities/oracle-submission.entity';
import { PaginatedResponseDto } from '../../common/dto/api-response.dto';
import { ThrottleOracle, ThrottleAdmin } from '../../common/decorators/throttle.decorator';

@ApiTags('oracle')
@ApiBearerAuth()
@Controller('oracle')
export class OracleController {
  constructor(private readonly oracleService: OracleService) {}

  @Get('status')
  @ThrottleAdmin()
  @Roles(UserRole.ADMIN, UserRole.VERIFIER)
  @ApiOperation({ summary: 'Get oracle node health status' })
  async getStatus() {
    return this.oracleService.getStatus();
  }

  @Get('submissions')
  @Roles(UserRole.ADMIN, UserRole.VERIFIER, UserRole.ORACLE)
  @ApiOperation({ summary: 'List oracle submission history (paginated)' })
  async getSubmissions(
    @Query() query: OracleQueryDto,
  ): Promise<PaginatedResponseDto<OracleSubmission>> {
    const result = await this.oracleService.getSubmissions(query);
    return PaginatedResponseDto.fromList(result);
  }

  @Get('pending')
  @Roles(UserRole.ADMIN, UserRole.ORACLE)
  @ApiOperation({ summary: 'List pending oracle submissions' })
  async getPending(): Promise<OracleSubmission[]> {
    return this.oracleService.getPendingSubmissions();
  }

  @Post('trigger')
  @ThrottleOracle()
  @Roles(UserRole.ADMIN, UserRole.ORACLE)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Manually trigger an oracle submission cycle' })
  async triggerSubmission(@Body() dto: TriggerSubmissionDto): Promise<OracleSubmission> {
    return this.oracleService.triggerSubmission(dto);
  }

  @Get('aggregate/:projectId')
  @Public()
  @ApiOperation({ summary: 'Aggregate verified readings for a project' })
  async aggregateReadings(
    @Param('projectId') projectId: string,
    @Query('startTime') startTime?: string,
    @Query('endTime') endTime?: string,
  ): Promise<AggregatedReading> {
    return this.oracleService.aggregateReadings(
      projectId,
      startTime ? new Date(startTime) : undefined,
      endTime ? new Date(endTime) : undefined,
    );
  }

  @Post('rounds/open')
  @ThrottleOracle()
  @Roles(UserRole.ADMIN, UserRole.ORACLE, UserRole.VERIFIER)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Open a new VWBA v2.0 commit-reveal MRV round on-chain' })
  async openMrvRound(@Body() dto: OpenMrvRoundDto) {
    return this.oracleService.openMrvRound(dto);
  }

  @Post('rounds/:roundId/commit')
  @ThrottleOracle()
  @Roles(UserRole.ADMIN, UserRole.ORACLE, UserRole.VERIFIER)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Compute VWBA assessment and commit salted claim hash on-chain' })
  async commitMrvRound(
    @Param('roundId', ParseIntPipe) roundId: number,
    @Body() dto: CommitMrvRoundDto,
  ) {
    return this.oracleService.commitMrvRound(roundId, dto);
  }

  @Post('rounds/:roundId/begin-reveal')
  @ThrottleOracle()
  @Roles(UserRole.ADMIN, UserRole.ORACLE, UserRole.VERIFIER)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Transition an MRV round from Commit to Reveal phase on-chain' })
  async beginMrvReveal(
    @Param('roundId', ParseIntPipe) roundId: number,
    @Body() dto: RoundProjectDto,
  ) {
    return this.oracleService.beginMrvReveal(roundId, dto.projectId);
  }

  @Post('rounds/:roundId/reveal')
  @ThrottleOracle()
  @Roles(UserRole.ADMIN, UserRole.ORACLE, UserRole.VERIFIER)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reveal committed VWBA claim and salt on-chain' })
  async revealMrvRound(
    @Param('roundId', ParseIntPipe) roundId: number,
    @Body() dto: RevealMrvRoundDto,
  ) {
    return this.oracleService.revealMrvRound(roundId, dto);
  }

  @Post('rounds/:roundId/finalize')
  @ThrottleOracle()
  @Roles(UserRole.ADMIN, UserRole.ORACLE, UserRole.VERIFIER)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Finalize an MRV round after its challenge window expires' })
  async finalizeMrvRound(
    @Param('roundId', ParseIntPipe) roundId: number,
    @Body() dto: RoundProjectDto,
  ) {
    return this.oracleService.finalizeMrvRound(roundId, dto.projectId);
  }

  @Get('rounds/:projectId/:roundId')
  @Public()
  @ApiOperation({ summary: 'Fetch on-chain state for an MRV reporting round' })
  async getMrvRound(
    @Param('projectId') projectId: string,
    @Param('roundId', ParseIntPipe) roundId: number,
  ) {
    return this.oracleService.getMrvRound(projectId, roundId);
  }
}
