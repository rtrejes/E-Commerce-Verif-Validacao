//  src/order-item/order-item.service.spec.ts

import { BadRequestException } from '@nestjs/common';
import { OrderItemService } from './order-item.service';

describe('OrderItemService - createOrderItems', () => {
  let service: OrderItemService;

  const orderItemsRepository = {
    create: jest.fn(),
    save: jest.fn(),
    find: jest.fn(),
  };

  const productService = {
    findOne: jest.fn(),
    reduceStock: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();

    service = new OrderItemService(
      orderItemsRepository as any,
      productService as any,
    );
  });

  it('deve lançar erro ao criar item de pedido com quantidade negativa', async () => {
    const product = {
      id: 1,
      name: 'Produto Teste',
      price: 50,
      stock: 10,
    };

    productService.findOne.mockResolvedValue(product);
    productService.reduceStock.mockResolvedValue({
      ...product,
      stock: 12,
    });

    orderItemsRepository.create.mockImplementation((item) => item);
    orderItemsRepository.save.mockResolvedValue(undefined);

    await expect(
      service.createOrderItems([
        {
          orderId: 1,
          productId: 1,
          quantity: -2,
        },
      ] as any),
    ).rejects.toThrow(BadRequestException);
  });
});