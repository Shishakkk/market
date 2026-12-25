import {
  AppError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError
} from '../utils/errors.js';
import { can } from '../utils/permissions.js';

export function createOrdersService({ ordersRepo, deliveryService, auditService }) {
  return {
    async createOrder(input, req) {
      const { items, customer, delivery, payment, deliveryPointId, promo } = input;

      // Агрегируем дублирующиеся productId перед расчётом доставки и передачей в БД
      const aggregatedMap = new Map();
      for (const item of items) {
        aggregatedMap.set(item.productId, (aggregatedMap.get(item.productId) || 0) + item.qty);
      }
      const normalizedItems = [...aggregatedMap].map(([productId, qty]) => ({ productId, qty }));

      const quote = await deliveryService.computeQuote({
        city: customer.city,
        address: customer.address,
        items: normalizedItems,
        mode: delivery,
        pointId: deliveryPointId
      });

      if (!quote.available) {
        const shortage = quote.shortages[0];
        await auditService.log({
          level: 'warn',
          action: 'order.rejected',
          req,
          status: 409,
          meta: {
            reason: 'out_of_stock',
            productId: shortage?.productId,
            requested: shortage?.requested,
            available: shortage?.available,
            shortages: quote.shortages
          }
        });
        throw new ConflictError(
          shortage?.title
            ? `Недостаточно на складе: ${shortage.title} (доступно ${shortage.available})`
            : 'Товара не хватает на складе',
          'out_of_stock',
          { fields: { items: 'Уменьшите количество или выберите другой товар' } }
        );
      }

      if (delivery === 'pickup') {
        if (!quote.selectedPoint) {
          throw new ValidationError('Выберите пункт выдачи', {
            deliveryPointId: 'Пункт выдачи обязателен'
          });
        }
        if (quote.selectedPoint.city !== customer.city) {
          throw new AppError(
            422,
            'pickup_city_mismatch',
            'Выбранный пункт выдачи находится в другом городе',
            { fields: { deliveryPointId: 'Выберите пункт в вашем городе' } }
          );
        }
        if (deliveryPointId && quote.selectedPointId !== deliveryPointId) {
          throw new AppError(422, 'pickup_point_unavailable', 'Пункт выдачи недоступен', {
            fields: { deliveryPointId: 'Выберите другой пункт' }
          });
        }
      }

      const timing = delivery === 'pickup' ? quote.pickup : quote.courier;
      const point = delivery === 'pickup' ? quote.selectedPoint : null;
      const deliveryEstimate = {
        mode: delivery,
        destination: quote.destination,
        distanceKm: timing?.distanceKm ?? 0,
        etaMinutes: timing?.etaMinutes ?? 0,
        etaFrom: timing?.etaFrom ?? null,
        etaTo: timing?.etaTo ?? null,
        etaLabel: timing?.etaLabel ?? '',
        pointId: point?.id ?? null,
        pointName: point?.name ?? null,
        warehouseCount: quote.fulfillment.warehouseCount,
        calculatedAt: quote.calculatedAt
      };

      const order = await ordersRepo.createAtomic({
        userDbId: req.user.dbId,
        userPublicId: req.user.id,
        customer,
        items: normalizedItems,
        delivery,
        payment,
        promo,
        deliveryPointId: point?.id ?? deliveryPointId,
        deliveryEstimate,
        quote
      });

      await auditService.log({
        action: 'order.created',
        req,
        status: 201,
        meta: {
          orderId: order.id,
          number: order.number,
          total: order.total,
          items: order.items.reduce((sum, i) => sum + i.qty, 0),
          delivery,
          deliveryPointId: order.deliveryPoint?.id ?? null,
          etaLabel: order.deliveryEstimate?.etaLabel ?? null,
          distanceKm: order.deliveryEstimate?.distanceKm ?? null,
          warehouses: order.allocations?.map((a) => a.warehouseId) ?? []
        }
      });
      return order;
    },

    async listOrders(all, req) {
      if (all && !can(req.user, 'orders.read.all')) {
        await auditService.log({
          level: 'security',
          action: 'access.denied',
          req,
          status: 403,
          meta: { required: 'orders.read.all', endpoint: req.originalUrl }
        });
        throw new ForbiddenError('Нет доступа к списку всех заказов');
      }
      return all ? ordersRepo.listAll() : ordersRepo.listByUser(req.user.id);
    },

    async getOrderById(idOrNumber, req) {
      const order = await ordersRepo.findByIdOrNumber(idOrNumber);
      if (!order) throw new NotFoundError('Заказ не найден', 'order_not_found');
      if (order.userId !== req.user.id && !can(req.user, 'orders.read.all')) {
        await auditService.log({
          level: 'security',
          action: 'access.denied',
          req,
          status: 403,
          meta: { required: 'orders.read.all', orderId: order.id }
        });
        throw new ForbiddenError('Нет доступа к этому заказу');
      }
      return order;
    },

    async updateStatus(idOrNumber, status, req) {
      const existing = await ordersRepo.findByIdOrNumber(idOrNumber);
      if (!existing) throw new NotFoundError('Заказ не найден', 'order_not_found');

      const { order, from, restored } = await ordersRepo.updateStatusAtomic(
        existing.id,
        status,
        req.user.email
      );

      await auditService.log({
        action: 'order.status.update',
        req,
        status: 200,
        meta: {
          orderId: order.id,
          number: order.number,
          from,
          to: status,
          ...(restored ? { restoredUnits: restored } : {})
        }
      });
      if (restored > 0) {
        await auditService.log({
          action: 'order.stock.restored',
          req,
          status: 200,
          meta: { orderId: order.id, number: order.number, units: restored }
        });
      }
      return order;
    },

    async cancelOwnOrder(idOrNumber, req) {
      const existing = await ordersRepo.findByIdOrNumber(idOrNumber);
      if (!existing) throw new NotFoundError('Заказ не найден', 'order_not_found');
      if (existing.userId !== req.user.id && !can(req.user, 'orders.update')) {
        throw new ForbiddenError('Вы можете отменять только собственные заказы');
      }
      if (existing.status !== 'new') {
        throw new ConflictError(
          'Самостоятельная отмена доступна только для заказов в статусе «new»',
          'cannot_cancel_status'
        );
      }
      return this.updateStatus(existing.id, 'cancelled', req);
    }
  };
}
