import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';

import { User } from 'src/user/entities/user.entity';
import { Category } from 'src/category/entities/category.entity';
import { Product } from 'src/product/entities/product.entity';
import { Cart } from 'src/cart/entities/cart.entity';
import { CartItem } from 'src/cart-items/entities/cart-item.entity';
import { Order } from 'src/order/entities/order.entity';
import { OrderItem } from 'src/order-item/entities/order-item.entity';

import { CartService } from 'src/cart/cart.service';
import { CartItemsService } from 'src/cart-items/cart-items.service';
import { ProductService } from 'src/product/product.service';
import { OrderService } from 'src/order/order.service';
import { OrderItemService } from 'src/order-item/order-item.service';

import {
  createFakeCartItemRepository,
  createFakeCartRepository,
  createFakeCategoryRepository,
  createFakeOrderItemRepository,
  createFakeOrderRepository,
  createFakeProductRepository,
  createFakeUserRepository,
} from './in-memory-repositories';

/**
 * TESTES DE INTEGRAÇÃO
 * ====================
 *
 * Jornada de usuário: "Finalizar Compra" (Checkout)
 *   1. Cliente adiciona produtos ao carrinho.
 *   2. Cliente ajusta a quantidade desejada de cada produto.
 *   3. Cliente finaliza o pedido (placeOrder).
 *   4. O sistema deve validar o estoque disponível e, em caso de
 *      indisponibilidade, NÃO deve deixar o sistema em um estado
 *      inconsistente (pedido "fantasma" no banco, estoque debitado sem
 *      pedido correspondente etc.) — essa é a regra de negócio central
 *      desta jornada, que envolve validação de regra de domínio
 *      (disponibilidade de estoque), e não apenas operações de CRUD.
 *
 * Nível do teste: INTEGRAÇÃO.
 * Diferente dos testes unitários (que isolam uma única classe e usam
 * mocks/stubs para todas as suas dependências) e dos testes de sistema/e2e
 * (que sobem a aplicação HTTP completa via supertest), aqui os 5 serviços
 * de domínio envolvidos na jornada — CartService, CartItemsService,
 * ProductService, OrderService e OrderItemService — são instanciados de
 * forma REAL, colaborando entre si exatamente como em produção. NENHUMA
 * regra de negócio é mockada.
 *
 * A única substituição é na camada de persistência: os Repository<T> do
 * TypeORM foram trocados por implementações em memória (ver
 * `./in-memory-repositories.ts`). Isso foi necessário porque o schema usa
 * um tipo de coluna específico do MySQL (`timestamp`), incompatível com os
 * drivers SQLite/SQL.js do TypeORM usados para subir um banco real em
 * memória, e o ambiente do grupo não conta com um MySQL disponível para os
 * testes automatizados. A fronteira substituída é apenas o SQL em si; toda
 * a lógica de negócio (cálculo de total, validação de estoque,
 * orquestração entre carrinho, pedido e produto) roda de ponta a ponta.
 */
describe('Integração - Checkout e validação de estoque', () => {
  async function buildTestContext() {
    const fakeUserRepo = createFakeUserRepository();
    const fakeCategoryRepo = createFakeCategoryRepository();
    const fakeProductRepo = createFakeProductRepository();
    const fakeCartItemRepo = createFakeCartItemRepository(fakeProductRepo);
    const fakeCartRepo = createFakeCartRepository(fakeCartItemRepo);
    const fakeOrderRepo = createFakeOrderRepository();
    const fakeOrderItemRepo = createFakeOrderItemRepository(fakeProductRepo);

    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        CartService,
        CartItemsService,
        ProductService,
        OrderService,
        OrderItemService,
        { provide: getRepositoryToken(User), useValue: fakeUserRepo },
        { provide: getRepositoryToken(Category), useValue: fakeCategoryRepo },
        { provide: getRepositoryToken(Product), useValue: fakeProductRepo },
        { provide: getRepositoryToken(Cart), useValue: fakeCartRepo },
        { provide: getRepositoryToken(CartItem), useValue: fakeCartItemRepo },
        { provide: getRepositoryToken(Order), useValue: fakeOrderRepo },
        { provide: getRepositoryToken(OrderItem), useValue: fakeOrderItemRepo },
      ],
    }).compile();

    const cartService = moduleRef.get(CartService);
    const productService = moduleRef.get(ProductService);
    const orderService = moduleRef.get(OrderService);

    const user = await fakeUserRepo.save(
      fakeUserRepo.create({
        name: 'Cliente Teste',
        email: `cliente${Date.now()}@teste.com`,
        password: 'hash-fake',
      }),
    );

    const category = await fakeCategoryRepo.save(
      fakeCategoryRepo.create({
        name: 'Eletrônicos',
        description: 'Categoria de teste',
      }),
    );

    return {
      cartService,
      productService,
      orderService,
      fakeProductRepo,
      fakeOrderRepo,
      user,
      category,
    };
  }

  it('SANITY CHECK: finaliza a compra com sucesso quando há estoque suficiente para todos os itens', async () => {
    const { cartService, orderService, fakeProductRepo, fakeOrderRepo, user, category } =
      await buildTestContext();

    const product = await fakeProductRepo.save(
      fakeProductRepo.create({
        name: 'Fone Bluetooth',
        description: 'Produto de teste',
        price: 100,
        stock: 5,
        category,
      }),
    );

    await cartService.addToCart({ productId: product.id }, user);
    await cartService.updateCart({ productId: product.id, quantity: 2 }, user);

    const order = await orderService.placeOrder(user);

    expect(order).toBeDefined();
    expect(order.orderItems).toHaveLength(1);

    const produtoAtualizado = await fakeProductRepo.findOne({ where: { id: product.id } });
    expect(produtoAtualizado.stock).toBe(3); // 5 - 2

    const pedidosDoUsuario = await fakeOrderRepo.find({ where: { user: { id: user.id } } });
    expect(pedidosDoUsuario).toHaveLength(1);
  });

  it('DEFEITO: permite definir no carrinho uma quantidade maior do que o estoque disponível', async () => {
    const { cartService, fakeProductRepo, user, category } = await buildTestContext();

    const product = await fakeProductRepo.save(
      fakeProductRepo.create({
        name: 'Mouse Gamer',
        description: 'Produto de teste',
        price: 50,
        stock: 3,
        category,
      }),
    );

    await cartService.addToCart({ productId: product.id }, user);

    // Regra de negócio esperada: não deveria ser possível reservar no
    // carrinho uma quantidade maior do que o estoque existente do produto.
    // O sistema atual (CartItemsService.updateCartItemQuantity) NÃO faz
    // essa validação, então este teste falha, evidenciando o defeito.
    await expect(
      cartService.updateCart({ productId: product.id, quantity: 10 }, user),
    ).rejects.toThrow();
  });

  it('DEFEITO: ao falhar a validação de estoque de um item, o pedido fica "órfão" e o estoque de outro item já foi debitado sem reversão (falta de atomicidade)', async () => {
    const { cartService, orderService, fakeProductRepo, fakeOrderRepo, user, category } =
      await buildTestContext();

    // Produto A: estoque suficiente
    const produtoA = await fakeProductRepo.save(
      fakeProductRepo.create({
        name: 'Teclado Mecânico',
        description: 'Produto de teste',
        price: 200,
        stock: 5,
        category,
      }),
    );

    // Produto B: estoque insuficiente para a quantidade que será pedida
    const produtoB = await fakeProductRepo.save(
      fakeProductRepo.create({
        name: 'Monitor 27"',
        description: 'Produto de teste',
        price: 900,
        stock: 1,
        category,
      }),
    );

    await cartService.addToCart({ productId: produtoA.id }, user);
    await cartService.addToCart({ productId: produtoB.id }, user);

    // Como updateCartItemQuantity não valida estoque (ver teste anterior),
    // é possível colocar 2 unidades do Produto B mesmo havendo apenas 1
    // em estoque — é isso que dispara a falha dentro de placeOrder().
    await cartService.updateCart({ productId: produtoB.id, quantity: 2 }, user);

    await expect(orderService.placeOrder(user)).rejects.toThrow();

    // Regra de negócio esperada: se o pedido não pôde ser concluído,
    // nenhum pedido deveria ter sido persistido e nenhum estoque deveria
    // ter sido debitado (operação tudo-ou-nada / atômica).
    const pedidosDoUsuario = await fakeOrderRepo.find({ where: { user: { id: user.id } } });
    expect(pedidosDoUsuario).toHaveLength(0);

    const produtoAAtualizado = await fakeProductRepo.findOne({ where: { id: produtoA.id } });
    expect(produtoAAtualizado.stock).toBe(5); // não deveria ter sido debitado
  });
});
