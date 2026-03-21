import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { VtuService } from './vtu.service';
import { PurchaseAirtimeDto } from './dto/airtime.dto';
import { PurchaseDataDto } from './dto/data.dto';
import { VerifyMeterDto, PurchaseElectricityDto } from './dto/eletricity.dto';
import { VerifyCableDto, PurchaseCableDto } from './dto/cable.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@Controller('vtu')
@UseGuards(JwtAuthGuard) 
export class VtuController {
  constructor(private readonly vtuService: VtuService) {}

  // ============== AIRTIME ==============

  // ✅ Tighter throttle on financial transactions: 10 per minute per user
  @Throttle({ default: { ttl: 60000, limit: 10 } })
  @Post('airtime')
  async purchaseAirtime(
    @CurrentUser('userId') userId: string,
    @Body() purchaseAirtimeDto: PurchaseAirtimeDto,
  ) {
    return await this.vtuService.purchaseAirtime(userId, purchaseAirtimeDto);
  }

  // ============== DATA ==============

  @Get('data/plans/:network')
  async getDataPlans(@Param('network') network: string) {
    return await this.vtuService.getDataPlans(network);
  }

  @Throttle({ default: { ttl: 60000, limit: 10 } })
  @Post('data')
  async purchaseData(
    @CurrentUser('userId') userId: string,
    @Body() purchaseDataDto: PurchaseDataDto,
  ) {
    return await this.vtuService.purchaseData(userId, purchaseDataDto);
  }

  @Post('electricity/verify')
  async verifyMeter(@Body() verifyMeterDto: VerifyMeterDto) {
    return await this.vtuService.verifyMeter(
      verifyMeterDto.disco,
      verifyMeterDto.meterNumber,
      verifyMeterDto.meterType,
    );
  }

  @Throttle({ default: { ttl: 60000, limit: 10 } })
  @Post('electricity')
  async purchaseElectricity(
    @CurrentUser('userId') userId: string,
    @Body() purchaseElectricityDto: PurchaseElectricityDto,
  ) {
    return await this.vtuService.purchaseElectricity(userId, purchaseElectricityDto);
  }

  // ============== CABLE TV ==============

  @Post('cable/verify')
  async verifySmartCard(@Body() verifyCableDto: VerifyCableDto) {
    return await this.vtuService.verifySmartCard(
      verifyCableDto.provider,
      verifyCableDto.smartCardNumber,
    );
  }

  @Get('cable/packages/:provider')
  async getCablePackages(@Param('provider') provider: string) {
    return await this.vtuService.getCablePackages(provider);
  }

  @Throttle({ default: { ttl: 60000, limit: 10 } })
  @Post('cable')
  async purchaseCable(
    @CurrentUser('userId') userId: string,
    @Body() purchaseCableDto: PurchaseCableDto,
  ) {
    return await this.vtuService.purchaseCable(userId, purchaseCableDto);
  }
}