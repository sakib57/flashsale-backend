import { Controller, Post, Get, Body, Param } from '@nestjs/common';
import { InventoryService } from './inventory.service';

@Controller('inventory')
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  @Post('init')
  async init(
    @Body() body: { storeId: string; variantId: string; quantity: number },
  ) {
    await this.inventoryService.initStock(
      body.storeId,
      body.variantId,
      body.quantity,
    );
    return { ok: true, stock: body.quantity };
  }

  @Post('reserve')
  async reserve(
    @Body() body: { storeId: string; variantId: string; quantity: number },
  ) {
    const reservationId = await this.inventoryService.reserve(
      body.storeId,
      body.variantId,
      body.quantity,
    );
    if (!reservationId) {
      return { success: false, message: 'Insufficient stock' };
    }
    return { success: true, reservationId };
  }

  @Get('stock/:storeId/:variantId')
  async getStock(
    @Param('storeId') storeId: string,
    @Param('variantId') variantId: string,
  ) {
    const stock = await this.inventoryService.getStock(storeId, variantId);
    return { storeId, variantId, stock };
  }
}
