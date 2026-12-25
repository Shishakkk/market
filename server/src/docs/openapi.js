export function buildOpenApiSpec({ serverUrl = 'http://127.0.0.1:4000' } = {}) {
  return {
    openapi: '3.0.3',
    info: {
      title: 'Красноярск Техника — API (MS SQL Server + Express 5)',
      version: '2.0.0',
      description:
        'Слоистый REST API интернет-магазина электроники «Красноярск Техника» на Node.js 20+, Express 5 и MS SQL Server (T-SQL). ' +
        'Поддерживает JWT access/refresh токены с отзывом сессий в БД, RBAC, транзакционное списание остатков по складам, избранное, доставку (курьер/ПВЗ), аудит и аналитику в часовом поясе Красноярска (UTC+7).'
    },
    servers: [
      { url: serverUrl, description: 'Локальный сервер' },
      { url: '/', description: 'Текущий хост' }
    ],
    tags: [
      { name: 'System', description: 'Состояние сервиса и документации' },
      { name: 'Auth', description: 'Регистрация, вход, refresh-токены, профиль и смена пароля' },
      { name: 'Catalog', description: 'Категории и каталог товаров' },
      { name: 'Delivery', description: 'Пункты выдачи, склады и расчёт доставки' },
      { name: 'Orders', description: 'Оформление, просмотр, отмена и смена статуса заказов' },
      { name: 'Favorites', description: 'Избранные товары пользователя' },
      { name: 'Events', description: 'Клиентская телеметрия (требует авторизацию)' },
      { name: 'Admin', description: 'Управление товарами, складами, пользователями, логами и статистикой' }
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'Access JWT токен, полученный из /api/auth/login или /api/auth/register'
        }
      },
      schemas: {
        ErrorResponse: {
          type: 'object',
          properties: {
            error: {
              type: 'object',
              required: ['code', 'message'],
              properties: {
                code: { type: 'string', example: 'validation_error' },
                message: { type: 'string', example: 'Ошибка валидации входных данных' },
                fields: { type: 'object', additionalProperties: { type: 'string' } }
              }
            }
          }
        },
        User: {
          type: 'object',
          properties: {
            id: { type: 'string', example: 'u-admin' },
            name: { type: 'string', example: 'Алексей Волков' },
            email: { type: 'string', format: 'email', example: 'admin@krastech.ru' },
            role: { type: 'string', enum: ['customer', 'manager', 'admin'] },
            roleLabel: { type: 'string', example: 'Администратор' },
            permissions: { type: 'array', items: { type: 'string' } },
            status: { type: 'string', enum: ['active', 'blocked'] },
            phone: { type: 'string' },
            city: { type: 'string', example: 'Красноярск' },
            address: { type: 'string' },
            createdAt: { type: 'string', format: 'date-time' }
          }
        },
        AuthResponse: {
          type: 'object',
          properties: {
            token: { type: 'string', description: 'Access JWT (HS256)' },
            refreshToken: { type: 'string', description: 'Refresh JWT с jti, хранимым в dbo.user_sessions' },
            expiresIn: { type: 'integer', example: 28800 },
            user: { $ref: '#/components/schemas/User' }
          }
        },
        Product: {
          type: 'object',
          properties: {
            id: { type: 'string', example: 'p-iphone16pro' },
            title: { type: 'string' },
            brand: { type: 'string' },
            category: { type: 'string' },
            price: { type: 'number' },
            oldPrice: { type: 'number', nullable: true },
            rating: { type: 'number' },
            reviews: { type: 'integer' },
            stock: { type: 'integer' },
            isActive: { type: 'boolean' },
            badge: { type: 'string', nullable: true },
            image: { type: 'string' },
            description: { type: 'string' },
            specs: { type: 'object', additionalProperties: { type: 'string' } },
            stockByWarehouse: { type: 'object', additionalProperties: { type: 'integer' } }
          }
        },
        OrderCreateRequest: {
          type: 'object',
          required: ['items', 'delivery'],
          properties: {
            items: {
              type: 'array',
              minItems: 1,
              maxItems: 50,
              items: {
                type: 'object',
                required: ['productId', 'qty'],
                properties: {
                  productId: { type: 'string', example: 'p-iphone16pro' },
                  qty: { type: 'integer', minimum: 1, maximum: 10 }
                }
              }
            },
            delivery: {
              type: 'object',
              required: ['type', 'city'],
              properties: {
                type: { type: 'string', enum: ['courier', 'pickup'] },
                city: { type: 'string', example: 'Красноярск' },
                address: { type: 'string', example: 'пр. Мира, 91' },
                pointId: { type: 'string', example: 'pvz-kja-1' }
              }
            },
            paymentMethod: { type: 'string', enum: ['card', 'sbp', 'on_delivery'], default: 'card' },
            customer: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                phone: { type: 'string' },
                email: { type: 'string', format: 'email' }
              }
            },
            comment: { type: 'string', maxLength: 500 }
          }
        },
        Order: {
          type: 'object',
          properties: {
            id: { type: 'string', example: 'KT-1001' },
            userId: { type: 'string' },
            status: { type: 'string', enum: ['new', 'processing', 'shipped', 'done', 'cancelled'] },
            items: { type: 'array', items: { type: 'object' } },
            subtotal: { type: 'number' },
            deliveryFee: { type: 'number' },
            total: { type: 'number' },
            delivery: { type: 'object' },
            paymentMethod: { type: 'string' },
            createdAt: { type: 'string', format: 'date-time' },
            updatedAt: { type: 'string', format: 'date-time' }
          }
        }
      }
    },
    paths: {
      '/api/health': {
        get: {
          tags: ['System'],
          summary: 'Проверка состояния API и подключения к MS SQL Server',
          responses: { '200': { description: 'Сервис и БД доступны' } }
        }
      },
      '/api/auth/register': {
        post: {
          tags: ['Auth'],
          summary: 'Регистрация нового покупателя',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['name', 'email', 'password'],
                  properties: {
                    name: { type: 'string', minLength: 2, maxLength: 100 },
                    email: { type: 'string', format: 'email' },
                    password: { type: 'string', minLength: 6, maxLength: 128 },
                    phone: { type: 'string' },
                    city: { type: 'string', default: 'Красноярск' },
                    address: { type: 'string' }
                  }
                }
              }
            }
          },
          responses: {
            '201': { description: 'Пользователь создан', content: { 'application/json': { schema: { $ref: '#/components/schemas/AuthResponse' } } } },
            '409': { description: 'Email уже зарегистрирован', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } },
            '422': { description: 'Ошибка валидации', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } }
          }
        }
      },
      '/api/auth/login': {
        post: {
          tags: ['Auth'],
          summary: 'Вход по email и паролю',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['email', 'password'],
                  properties: {
                    email: { type: 'string', format: 'email' },
                    password: { type: 'string', maxLength: 128 }
                  }
                }
              }
            }
          },
          responses: {
            '200': { description: 'Успешный вход', content: { 'application/json': { schema: { $ref: '#/components/schemas/AuthResponse' } } } },
            '401': { description: 'Неверные учётные данные' },
            '403': { description: 'Аккаунт заблокирован' }
          }
        }
      },
      '/api/auth/refresh': {
        post: {
          tags: ['Auth'],
          summary: 'Обновление пары токенов (ротация refresh-токена)',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['refreshToken'],
                  properties: { refreshToken: { type: 'string' } }
                }
              }
            }
          },
          responses: {
            '200': { description: 'Новая пара токенов', content: { 'application/json': { schema: { $ref: '#/components/schemas/AuthResponse' } } } },
            '401': { description: 'Недействительный или отозванный refresh-токен' }
          }
        }
      },
      '/api/auth/logout': {
        post: {
          tags: ['Auth'],
          summary: 'Выход из текущей сессии (отзыв токена в dbo.user_sessions)',
          security: [{ bearerAuth: [] }],
          responses: { '200': { description: 'Сессия отозвана' } }
        }
      },
      '/api/auth/logout-all': {
        post: {
          tags: ['Auth'],
          summary: 'Завершение всех активных сессий пользователя (инкремент token_version)',
          security: [{ bearerAuth: [] }],
          responses: { '200': { description: 'Все сессии отозваны' } }
        }
      },
      '/api/auth/me': {
        get: {
          tags: ['Auth'],
          summary: 'Профиль текущего пользователя и его права',
          security: [{ bearerAuth: [] }],
          responses: { '200': { description: 'Профиль пользователя' }, '401': { description: 'Не авторизован' } }
        }
      },
      '/api/auth/change-password': {
        post: {
          tags: ['Auth'],
          summary: 'Смена пароля с отзывом всех прежних сессий',
          security: [{ bearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['currentPassword', 'newPassword'],
                  properties: {
                    currentPassword: { type: 'string' },
                    newPassword: { type: 'string', minLength: 6, maxLength: 128 }
                  }
                }
              }
            }
          },
          responses: { '200': { description: 'Пароль обновлён, выданы новые токены' }, '400': { description: 'Неверный текущий пароль' } }
        }
      },
      '/api/auth/profile': {
        patch: {
          tags: ['Auth'],
          summary: 'Обновление профиля (включая город Красноярск и адрес)',
          security: [{ bearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    phone: { type: 'string' },
                    city: { type: 'string', example: 'Красноярск' },
                    address: { type: 'string' }
                  }
                }
              }
            }
          },
          responses: { '200': { description: 'Профиль обновлён' }, '422': { description: 'Неподдерживаемый город или неверные данные' } }
        }
      },
      '/api/categories': {
        get: {
          tags: ['Catalog'],
          summary: 'Список категорий с количеством активных товаров',
          responses: { '200': { description: 'Список категорий' } }
        }
      },
      '/api/products': {
        get: {
          tags: ['Catalog'],
          summary: 'Список активных товаров с фильтрацией, сортировкой и пагинацией',
          parameters: [
            { name: 'q', in: 'query', schema: { type: 'string' } },
            { name: 'category', in: 'query', schema: { type: 'string' } },
            { name: 'brand', in: 'query', schema: { type: 'string' } },
            { name: 'minPrice', in: 'query', schema: { type: 'number' } },
            { name: 'maxPrice', in: 'query', schema: { type: 'number' } },
            { name: 'inStock', in: 'query', schema: { type: 'boolean' } },
            { name: 'sort', in: 'query', schema: { type: 'string', enum: ['popular', 'price-asc', 'price-desc', 'rating', 'discount'] } },
            { name: 'limit', in: 'query', schema: { type: 'integer' } },
            { name: 'offset', in: 'query', schema: { type: 'integer' } }
          ],
          responses: { '200': { description: 'Список товаров' } }
        }
      },
      '/api/products/{id}': {
        get: {
          tags: ['Catalog'],
          summary: 'Карточка товара и похожие позиции',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Данные товара' }, '404': { description: 'Товар не найден' } }
        }
      },
      '/api/delivery/points': {
        get: {
          tags: ['Delivery'],
          summary: 'Список городов, складов и пунктов выдачи заказов (ПВЗ)',
          responses: { '200': { description: 'Данные доставки' } }
        }
      },
      '/api/delivery/estimate': {
        get: {
          tags: ['Delivery'],
          summary: 'Расчёт стоимости, расстояния и сроков доставки',
          parameters: [
            { name: 'city', in: 'query', schema: { type: 'string', example: 'Красноярск' } },
            { name: 'type', in: 'query', schema: { type: 'string', enum: ['courier', 'pickup'] } },
            { name: 'address', in: 'query', schema: { type: 'string' } },
            { name: 'pointId', in: 'query', schema: { type: 'string' } },
            { name: 'subtotal', in: 'query', schema: { type: 'number' } }
          ],
          responses: { '200': { description: 'Расчёт доставки' } }
        }
      },
      '/api/orders': {
        get: {
          tags: ['Orders'],
          summary: 'Список заказов (свои для покупателя, все для менеджера/админа)',
          security: [{ bearerAuth: [] }],
          responses: { '200': { description: 'Список заказов' } }
        },
        post: {
          tags: ['Orders'],
          summary: 'Создание заказа с атомарным списанием остатков и проверкой лимита 10 шт./товар',
          security: [{ bearerAuth: [] }],
          requestBody: {
            required: true,
            content: { 'application/json': { schema: { $ref: '#/components/schemas/OrderCreateRequest' } } }
          },
          responses: {
            '201': { description: 'Заказ создан', content: { 'application/json': { schema: { type: 'object', properties: { order: { $ref: '#/components/schemas/Order' } } } } } },
            '409': { description: 'Недостаточно остатков на складах' },
            '422': { description: 'Ошибка валидации или превышен лимит 10 шт. на товар' }
          }
        }
      },
      '/api/orders/{id}': {
        get: {
          tags: ['Orders'],
          summary: 'Детали заказа с историей статусов',
          security: [{ bearerAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Заказ' }, '403': { description: 'Нет доступа' }, '404': { description: 'Не найден' } }
        }
      },
      '/api/orders/{id}/cancel': {
        post: {
          tags: ['Orders'],
          summary: 'Отмена собственного нового заказа покупателем с возвратом остатков на склад',
          security: [{ bearerAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Заказ отменён' }, '409': { description: 'Отмена недоступна для текущего статуса' } }
        }
      },
      '/api/orders/{id}/status': {
        patch: {
          tags: ['Orders'],
          summary: 'Смена статуса заказа (менеджер/админ, с валидацией переходов)',
          security: [{ bearerAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['status'],
                  properties: {
                    status: { type: 'string', enum: ['new', 'processing', 'shipped', 'done', 'cancelled'] },
                    comment: { type: 'string' }
                  }
                }
              }
            }
          },
          responses: { '200': { description: 'Статус обновлён' }, '409': { description: 'Недопустимый переход статуса' } }
        }
      },
      '/api/favorites': {
        get: {
          tags: ['Favorites'],
          summary: 'Список избранных товаров текущего пользователя',
          security: [{ bearerAuth: [] }],
          responses: { '200': { description: 'Избранные товары' } }
        }
      },
      '/api/favorites/{productId}': {
        post: {
          tags: ['Favorites'],
          summary: 'Добавить товар в избранное',
          security: [{ bearerAuth: [] }],
          parameters: [{ name: 'productId', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '201': { description: 'Добавлено в избранное' }, '404': { description: 'Товар не найден' } }
        },
        delete: {
          tags: ['Favorites'],
          summary: 'Удалить товар из избранного',
          security: [{ bearerAuth: [] }],
          parameters: [{ name: 'productId', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Удалено из избранного' } }
        }
      },
      '/api/events': {
        post: {
          tags: ['Events'],
          summary: 'Запись клиентского события в журнал аудита (требует авторизацию)',
          security: [{ bearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['action'],
                  properties: {
                    action: { type: 'string', maxLength: 80 },
                    meta: { type: 'object' }
                  }
                }
              }
            }
          },
          responses: { '202': { description: 'Событие принято' }, '401': { description: 'Требуется авторизация' } }
        }
      },
      '/api/admin/products': {
        get: {
          tags: ['Admin'],
          summary: 'Все товары (включая архивные) и остатки по складам',
          security: [{ bearerAuth: [] }],
          responses: { '200': { description: 'Список товаров' } }
        },
        post: {
          tags: ['Admin'],
          summary: 'Создать новый товар',
          security: [{ bearerAuth: [] }],
          responses: { '201': { description: 'Товар создан' } }
        }
      },
      '/api/admin/products/{id}': {
        put: {
          tags: ['Admin'],
          summary: 'Обновить карточку товара',
          security: [{ bearerAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Товар обновлён' } }
        },
        delete: {
          tags: ['Admin'],
          summary: 'Удалить товар (или архивировать, если есть связанные заказы)',
          security: [{ bearerAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Товар удалён/архивирован' } }
        }
      },
      '/api/admin/products/{id}/archive': {
        patch: {
          tags: ['Admin'],
          summary: 'Архивация / разархивация товара (soft-hide is_active)',
          security: [{ bearerAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { type: 'object', required: ['active'], properties: { active: { type: 'boolean' } } }
              }
            }
          },
          responses: { '200': { description: 'Состояние активности обновлено' } }
        }
      },
      '/api/admin/warehouses': {
        get: {
          tags: ['Admin'],
          summary: 'Склады и распределение остатков',
          security: [{ bearerAuth: [] }],
          responses: { '200': { description: 'Данные складов' } }
        }
      },
      '/api/admin/warehouses/{warehouseId}/stocks/{productId}': {
        patch: {
          tags: ['Admin'],
          summary: 'Установить остаток товара на складе',
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: 'warehouseId', in: 'path', required: true, schema: { type: 'string' } },
            { name: 'productId', in: 'path', required: true, schema: { type: 'string' } }
          ],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { type: 'object', required: ['qty'], properties: { qty: { type: 'integer', minimum: 0, maximum: 100000 } } }
              }
            }
          },
          responses: { '200': { description: 'Остаток обновлён' } }
        }
      },
      '/api/admin/delivery/map': {
        get: {
          tags: ['Admin'],
          summary: 'Карта доставки: склады, ПВЗ и ближайшие точки для клиентов',
          security: [{ bearerAuth: [] }],
          responses: { '200': { description: 'Данные карты доставки' } }
        }
      },
      '/api/admin/users': {
        get: {
          tags: ['Admin'],
          summary: 'Список пользователей и статистика их заказов',
          security: [{ bearerAuth: [] }],
          responses: { '200': { description: 'Список пользователей' } }
        }
      },
      '/api/admin/users/{id}/role': {
        patch: {
          tags: ['Admin'],
          summary: 'Изменить роль пользователя (с защитой последнего администратора)',
          security: [{ bearerAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Роль обновлена' }, '409': { description: 'Нельзя понизить себя или последнего админа' } }
        }
      },
      '/api/admin/users/{id}/status': {
        patch: {
          tags: ['Admin'],
          summary: 'Заблокировать или разблокировать пользователя (с отзывом сессий)',
          security: [{ bearerAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { type: 'object', required: ['status'], properties: { status: { type: 'string', enum: ['active', 'blocked'] } } }
              }
            }
          },
          responses: { '200': { description: 'Статус пользователя обновлён' }, '409': { description: 'Нельзя заблокировать себя или последнего админа' } }
        }
      },
      '/api/admin/logs': {
        get: {
          tags: ['Admin'],
          summary: 'Журнал аудита с фильтрацией',
          security: [{ bearerAuth: [] }],
          responses: { '200': { description: 'Записи аудита' } }
        }
      },
      '/api/admin/stats': {
        get: {
          tags: ['Admin'],
          summary: 'Сводная статистика и дневные продажи в часовом поясе Красноярска (UTC+7)',
          security: [{ bearerAuth: [] }],
          responses: { '200': { description: 'Аналитика дашборда' } }
        }
      }
    }
  };
}
