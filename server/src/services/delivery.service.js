import {
  buildDeliveryQuote,
  describeUserDelivery,
  getCity,
  parseItemsQuery,
  publicDeliveryData
} from '../delivery.js';
import { AppError, ValidationError } from '../utils/errors.js';
import { geocodeAddress } from '../utils/geocoder.js';
import { ALLOWED_CITIES_TEXT } from '../validators/schemas.js';

export function createDeliveryService({
  deliveryRepo,
  warehousesRepo,
  productsRepo,
  usersRepo
}) {
  return {
    async getPublicPoints() {
      const [warehouses, pickupPoints] = await Promise.all([
        warehousesRepo.listWarehouses(),
        deliveryRepo.listPickupPoints()
      ]);
      return {
        ...publicDeliveryData(warehouses, pickupPoints),
        generatedAt: new Date().toISOString()
      };
    },

    async computeQuote({ city, address, items, mode = 'courier', pointId = null }) {
      const [products, stocks, warehouses, pickupPoints, destination] = await Promise.all([
        productsRepo.listAll({ includeInactive: false }),
        warehousesRepo.listAllStocks(),
        warehousesRepo.listWarehouses(),
        deliveryRepo.listPickupPoints(),
        geocodeAddress(city, address)
      ]);

      return buildDeliveryQuote({
        products,
        stocks,
        warehouses,
        pickupPoints,
        city,
        address,
        items,
        mode,
        pointId,
        destination
      });
    },

    async estimateFromQuery(query) {
      const city = String(query.city || '').trim().slice(0, 80);
      const address = String(query.address || '').trim().slice(0, 220);
      const delivery = query.delivery === 'pickup' ? 'pickup' : 'courier';
      const pointId = String(query.pointId || '').trim().slice(0, 80) || null;
      const items = parseItemsQuery(query.items).map((item) => ({
        productId: item.productId,
        qty: Math.min(Math.max(Math.trunc(Number(item.qty) || 1), 1), 10)
      }));

      const fields = {};
      const citySupported = Boolean(getCity(city));
      if (!citySupported) fields.city = `Доставка в этот город пока недоступна. ${ALLOWED_CITIES_TEXT}`;
      if (address.length < 5) fields.address = 'Укажите улицу, дом и квартиру';
      if (!items.length) fields.items = 'Добавьте товары для расчёта';
      if (items.length > 30) fields.items = 'Слишком много позиций';

      if (Object.keys(fields).length) {
        throw new AppError(
          422,
          citySupported ? 'delivery_estimate_invalid' : 'city_not_supported',
          citySupported ? 'Проверьте адрес доставки' : 'Доставка в этот город пока недоступна',
          { fields }
        );
      }

      const quote = await this.computeQuote({ city, address, items, mode: delivery, pointId });
      return { quote, calculatedAt: quote.calculatedAt };
    },

    async getAdminMap() {
      const [warehouses, pickupPoints, rawUsers] = await Promise.all([
        warehousesRepo.listWarehouses(),
        deliveryRepo.listPickupPoints(),
        usersRepo.listAllWithOrderStats()
      ]);

      const users = rawUsers.map((user) => {
        const desc = describeUserDelivery(user, pickupPoints, warehouses);
        return {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          city: user.city,
          address: user.address ?? '',
          location: desc.location,
          nearestPoint: desc.nearestPoint,
          distanceKm: desc.distanceKm,
          travelMode: desc.travelMode ?? 'walk',
          travelLabel: desc.travelLabel ?? '',
          readyMinutes: desc.readyMinutes ?? 0,
          etaLabel: desc.etaLabel ?? ''
        };
      });

      const withDist = users.filter((u) => u.distanceKm > 0);
      const average = withDist.length
        ? Math.round((withDist.reduce((s, u) => s + u.distanceKm, 0) / withDist.length) * 10) / 10
        : 0;

      return {
        ...publicDeliveryData(warehouses, pickupPoints),
        users,
        stats: {
          users: users.length,
          pickupPoints: pickupPoints.length,
          warehouses: warehouses.length,
          cities: warehouses.length,
          averageDistanceKm: average
        },
        generatedAt: new Date().toISOString()
      };
    }
  };
}
