/**
 * Implementações em memória, "no espírito" da interface `Repository<T>` do
 * TypeORM, cobrindo apenas os métodos realmente usados pelos serviços
 * envolvidos na jornada de checkout (CartService, CartItemsService,
 * ProductService, OrderService, OrderItemService).
 *
 * Cada `create*Repository` recebe (quando necessário) a referência do
 * repositório "relacionado" para poder resolver, de forma simples, as
 * relações (`relations: [...]`) que o código de produção pede — por
 * exemplo, `Cart` precisa enxergar seus `cartItems` e o `product` de cada
 * item.
 */

let idCounter = 1;
function nextId() {
  return idCounter++;
}

export function createFakeUserRepository() {
  const rows: any[] = [];
  return {
    create: (partial: any) => ({ ...partial }),
    save: async (entity: any) => {
      if (entity.id == null) entity.id = nextId();
      const idx = rows.findIndex((r) => r.id === entity.id);
      if (idx >= 0) rows[idx] = { ...rows[idx], ...entity };
      else rows.push({ ...entity });
      return rows.find((r) => r.id === entity.id);
    },
    findOne: async ({ where }: any) => rows.find((r) => r.id === where.id) ?? null,
  };
}

export function createFakeCategoryRepository() {
  const rows: any[] = [];
  return {
    create: (partial: any) => ({ ...partial }),
    save: async (entity: any) => {
      if (entity.id == null) entity.id = nextId();
      const idx = rows.findIndex((r) => r.id === entity.id);
      if (idx >= 0) rows[idx] = { ...rows[idx], ...entity };
      else rows.push({ ...entity });
      return rows.find((r) => r.id === entity.id);
    },
    findOne: async ({ where }: any) => rows.find((r) => r.id === where.id) ?? null,
  };
}

export function createFakeProductRepository() {
  const rows: any[] = [];
  return {
    create: (partial: any) => ({ ...partial }),
    save: async (entity: any) => {
      if (entity.id == null) entity.id = nextId();
      const idx = rows.findIndex((r) => r.id === entity.id);
      if (idx >= 0) rows[idx] = { ...rows[idx], ...entity };
      else rows.push({ ...entity });
      return rows.find((r) => r.id === entity.id);
    },
    findOne: async ({ where }: any) => rows.find((r) => r.id === where.id) ?? null,
    __findByIdSync: (id: number) => rows.find((r) => r.id === id) ?? null,
  };
}

export function createFakeCartItemRepository(fakeProductRepo: ReturnType<typeof createFakeProductRepository>) {
  const rows: any[] = [];
  return {
    create: (partial: any) => ({ ...partial }),
    save: async (entity: any) => {
      if (entity.id == null) entity.id = nextId();
      const idx = rows.findIndex((r) => r.id === entity.id);
      if (idx >= 0) rows[idx] = { ...rows[idx], ...entity };
      else rows.push({ ...entity });
      return rows.find((r) => r.id === entity.id);
    },
    findOne: async ({ where }: any) =>
      rows.find(
        (r) =>
          (where.cart == null || r.cart.id === where.cart.id) &&
          (where.product == null || r.product.id === where.product.id),
      ) ?? null,
    find: async ({ where }: any = {}) =>
      rows.filter((r) => where?.cart == null || r.cart.id === where.cart.id),
    remove: async (entity: any) => {
      const idx = rows.findIndex((r) => r.id === entity.id);
      if (idx >= 0) rows.splice(idx, 1);
    },
    delete: async (criteria: any) => {
      const cartId = criteria?.cart?.id;
      for (let i = rows.length - 1; i >= 0; i--) {
        if (cartId == null || rows[i].cart.id === cartId) rows.splice(i, 1);
      }
    },
    // usado internamente pelo fake do Cart para montar `cartItems`
    __listByCartId: (cartId: number) =>
      rows
        .filter((r) => r.cart.id === cartId)
        .map((r) => ({
          ...r,
          product: fakeProductRepo['__findByIdSync']?.(r.product.id) ?? r.product,
        })),
  };
}

export function createFakeCartRepository(
  fakeCartItemRepo: ReturnType<typeof createFakeCartItemRepository>,
) {
  const rows: any[] = [];
  return {
    create: (partial: any) => ({ ...partial }),
    save: async (entity: any) => {
      if (entity.id == null) entity.id = nextId();
      const idx = rows.findIndex((r) => r.id === entity.id);
      if (idx >= 0) rows[idx] = { ...rows[idx], ...entity };
      else rows.push({ ...entity });
      return rows.find((r) => r.id === entity.id);
    },
    findOne: async ({ where }: any) => {
      const cart = where.id != null
        ? rows.find((r) => r.id === where.id)
        : rows.find((r) => r.user.id === where.user.id);
      if (!cart) return null;
      return { ...cart, cartItems: fakeCartItemRepo.__listByCartId(cart.id) };
    },
    delete: async (id: number) => {
      const idx = rows.findIndex((r) => r.id === id);
      if (idx >= 0) rows.splice(idx, 1);
    },
  };
}

export function createFakeOrderRepository() {
  const rows: any[] = [];
  return {
    create: (partial: any) => ({ ...partial }),
    save: async (entity: any) => {
      if (entity.id == null) entity.id = nextId();
      const idx = rows.findIndex((r) => r.id === entity.id);
      if (idx >= 0) rows[idx] = { ...rows[idx], ...entity };
      else rows.push({ ...entity });
      return rows.find((r) => r.id === entity.id);
    },
    find: async ({ where }: any = {}) =>
      rows.filter((r) => where?.user == null || r.user.id === where.user.id),
    findOneBy: async ({ id }: any) => rows.find((r) => r.id === id) ?? null,
  };
}

export function createFakeOrderItemRepository(
  fakeProductRepo: ReturnType<typeof createFakeProductRepository>,
) {
  const rows: any[] = [];
  return {
    create: (partial: any) => ({ ...partial }),
    save: async (entities: any) => {
      const list = Array.isArray(entities) ? entities : [entities];
      for (const entity of list) {
        if (entity.id == null) entity.id = nextId();
        const idx = rows.findIndex((r) => r.id === entity.id);
        if (idx >= 0) rows[idx] = { ...rows[idx], ...entity };
        else rows.push({ ...entity });
      }
      return entities;
    },
    find: async ({ where }: any = {}) =>
      rows
        .filter((r) => where?.order == null || r.order.id === where.order.id)
        .map((r) => ({ ...r, product: fakeProductRepo['__findByIdSync']?.(r.product.id) ?? r.product })),
  };
}
