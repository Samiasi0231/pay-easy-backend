import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { TransactionsService } from './transactions.service';
import { TransactionQueryDto } from './dto/transaction-query.dot';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@Controller('transactions')
@UseGuards(JwtAuthGuard)
export class TransactionsController {
  constructor(private readonly transactionsService: TransactionsService) {}

  @Get()
  async findAll(
    @CurrentUser('userId') userId: string,
    @Query() query: TransactionQueryDto,
  ) {
    return await this.transactionsService.findUserTransactions(userId, query);
  }

  @Get('statistics')
  async getStatistics(
    @CurrentUser('userId') userId: string,
    @Query('period') period: string = '30days',
  ) {
    return await this.transactionsService.getStatistics(userId, period);
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return await this.transactionsService.findById(id);
  }
}