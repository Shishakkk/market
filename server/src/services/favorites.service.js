import { NotFoundError } from '../utils/errors.js';

export function createFavoritesService({ favoritesRepo }) {
  return {
    list(user) {
      return favoritesRepo.listSlugsForUser(user.dbId);
    },
    async add(user, productSlug) {
      const ok = await favoritesRepo.add(user.dbId, productSlug);
      if (!ok) throw new NotFoundError('Товар не найден', 'product_not_found');
      return favoritesRepo.listSlugsForUser(user.dbId);
    },
    async remove(user, productSlug) {
      await favoritesRepo.remove(user.dbId, productSlug);
      return favoritesRepo.listSlugsForUser(user.dbId);
    }
  };
}
