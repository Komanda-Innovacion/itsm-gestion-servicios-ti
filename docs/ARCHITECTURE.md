# Arquitectura del Proyecto

## Patrón Arquitectónico: Repository + Service

Este proyecto sigue el patrón **Repository + Service** para mantener una arquitectura limpia y consistente.

```
src/
├── repositories/          # Capa de acceso a datos
Repository.ts  #│   ├── Base Clase base con métodos CRUD genéricos
│   ├── ProfileRepository.ts
│   ├── PurchaseRepository.ts
│   └── HelpdeskClientRepository.ts
├── services/              # Capa de lógica de negocio
│   ├── profileService.ts
│   ├── purchaseDataService.ts
│   └── helpdeskClientService.ts
└── types/                 # Tipos compartidos
```

## Estructura de un Repository

```typescript
// repositories/UserRepository.ts
import { BaseRepository } from "@/repositories/BaseRepository";
import { User } from "@/types/user";

export class UserRepository extends BaseRepository<User> {
  constructor() {
    super("users"); // Nombre de la tabla
  }

  // Métodos específicos del dominio
  async findByEmail(email: string) {
    const { data, error } = await supabase.from("users").select("*").eq("email", email).single();

    if (error) throw error;
    return data;
  }

  async search(query: string) {
    // ...
  }
}

export const userRepository = new UserRepository();
```

## Estructura de un Service

```typescript
// services/userService.ts
import { userRepository } from "@/repositories/UserRepository";
import { User } from "@/types/user";

export const userService = {
  async getUser(id: string) {
    return userRepository.findById(id);
  },

  async createUser(data: Partial<User>) {
    // Lógica de negocio adicional
    return userRepository.create(data);
  },

  async updateUser(id: string, data: Partial<User>) {
    return userRepository.update(id, data);
  },

  async deleteUser(id: string) {
    return userRepository.delete(id);
  },
};
```

## Principios Aplicados

### 1. Single Responsibility Principle (SRP)

- **Repository**: Solo acceso a datos
- **Service**: Solo lógica de negocio
- **Component/Page**: Solo presentación

### 2. Dependency Inversion

- Los servicios dependen de abstracciones (repositorios)
- Facilita el testing con mocks

### 3. Don't Repeat Yourself (DRY)

- BaseRepository proporciona métodos CRUD genéricos
- Evita duplicación de código de acceso a datos

## Métodos del BaseRepository

| Método                                  | Descripción           |
| --------------------------------------- | --------------------- |
| `findById(id)`                          | Buscar por ID         |
| `findAll()`                             | Obtener todos         |
| `create(data)`                          | Crear registro        |
| `update(id, data)`                      | Actualizar registro   |
| `delete(id)`                            | Eliminar registro     |
| `findByField(field, value)`             | Buscar por campo      |
| `count(conditions?)`                    | Contar registros      |
| `paginate(page, pageSize, conditions?)` | Paginación            |
| `upsert(data, onConflict)`              | Insertar o actualizar |

## Convenciones de Nombrado

### Archivos

- Repository: `PascalCaseRepository.ts`
- Service: `camelCaseService.ts`
- Type: `PascalCase.ts`

### Clases

- Repository: `PascalCaseRepository`
- Service: No usar clases, usar objetos con métodos

### Métodos

- Repository: `camelCase`
- Service: `camelCase`

## Manejo de Errores

Todos los repositorios usan `RepositoryError` para errores consistentes:

```typescript
try {
  await repository.create(data);
} catch (error) {
  if (error instanceof RepositoryError) {
    // Manejar error de repositorio
  }
}
```

## Importaciones

```typescript
// Repository
import { BaseRepository } from "@/repositories/BaseRepository";

// Service
import { profileService } from "@/services/profileService";
// o
import { profileRepository } from "@/repositories/ProfileRepository";
```

## Backward Compatibility

Los servicios existentes mantienen compatibilidad hacia atrás:

```typescript
// Antigua importación (todavía funciona)
import { ticketService } from "@/services/ticketService";

// Nueva importación (recomendada)
import { ticketCrudService } from "@/services/ticketCrudService";
```
