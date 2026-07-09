import { BadRequestException } from '@nestjs/common';
import { ProductService } from './product.service';

describe('ProductService - reduceStock', () => {
  let service: ProductService;

  const productsRepository = {
    findOne: jest.fn(),
    save: jest.fn(),
  };

  const categoryRepository = {
    findOne: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();

    service = new ProductService(
      productsRepository as any,
      categoryRepository as any,
    );
  });

  it('deve lançar erro ao tentar reduzir estoque com quantidade negativa', async () => {
    const product = {
      id: 1,
      name: 'Produto Teste',
      stock: 10,
    };

    productsRepository.findOne.mockResolvedValue(product);
    productsRepository.save.mockResolvedValue({
      ...product,
      stock: 13,
    });

    await expect(service.reduceStock(1, -3)).rejects.toThrow(
      BadRequestException,
    );
  });
});

describe('ProductService - updateStock', () => {
  let service: ProductService;

  const productsRepository = {
    findOne: jest.fn(),
    save: jest.fn(),
  };

  const categoryRepository = {
    findOne: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();

    service = new ProductService(
      productsRepository as any,
      categoryRepository as any,
    );
  });

  it('deve lançar erro ao tentar atualizar o estoque para valor negativo', async () => {
    const product = {
      id: 1,
      name: 'Produto Teste',
      stock: 10,
    };

    productsRepository.findOne.mockResolvedValue(product);
    productsRepository.save.mockImplementation(async (product) => product);

    await expect(
      service.updateStock(1, { stock: -5 } as any),
    ).rejects.toThrow(BadRequestException);
  });
});

describe('ProductService - create', () => {
  let service: ProductService;

  const productsRepository = {
    findOne: jest.fn(),
    save: jest.fn(),
    create: jest.fn(),
  };

  const categoryRepository = {
    findOne: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();

    service = new ProductService(
      productsRepository as any,
      categoryRepository as any,
    );
  });

  it('deve lançar erro ao tentar criar produto com preço negativo', async () => {
    const category = {
      id: 1,
      name: 'Categoria Teste',
    };

    const createProductDto = {
      name: 'Produto com preço inválido',
      description: 'Produto de teste',
      price: -100,
      stock: 10,
      categoryId: 1,
    };

    categoryRepository.findOne.mockResolvedValue(category);

    productsRepository.create.mockReturnValue({
      ...createProductDto,
      category,
    });

    productsRepository.save.mockImplementation(async (product) => product);

    await expect(service.create(createProductDto as any)).rejects.toThrow(
      BadRequestException,
    );
  });
});