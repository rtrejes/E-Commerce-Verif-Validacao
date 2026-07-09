//  src/cart-items/cart-items.service.spec.ts

import { BadRequestException } from '@nestjs/common';
import { CartItemsService } from './cart-items.service';

describe('CartItemsService - updateCartItemQuantity', () => {
  let service: CartItemsService;

  const cartItemRepository = {
    findOne: jest.fn(),
    save: jest.fn(),
  };

  const productRepository = {
    findOne: jest.fn(),
  };

  const cartRepository = {
    findOne: jest.fn(),
    delete: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();

    service = new CartItemsService(
      cartItemRepository as any,
      productRepository as any,
      cartRepository as any,
    );
  });

  it('deve lançar erro ao tentar atualizar item do carrinho com quantidade zero', async () => {
    const cartItem = {
      id: 1,
      quantity: 2,
      cart: { id: 1 },
      product: { id: 10 },
    };

    cartItemRepository.findOne.mockResolvedValue(cartItem);
    cartItemRepository.save.mockImplementation(async (item) => item);

    await expect(
      service.updateCartItemQuantity({
        cartId: 1,
        productId: 10,
        quantity: 0,
      } as any),
    ).rejects.toThrow(BadRequestException);
  });
});