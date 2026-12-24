# Pokémon Guess

## Publicar en GitHub Pages

1. Sube todos los archivos de esta carpeta a la raíz de un repositorio de GitHub.
2. En GitHub, abre **Settings → Pages**.
3. En **Build and deployment → Source**, selecciona **GitHub Actions**.
4. En la pestaña **Actions**, espera a que termine **Deploy to GitHub Pages**.
5. Abre la dirección que GitHub muestra en **Settings → Pages**.

El proyecto usa `base: './'` para cargar sus archivos correctamente aunque el repositorio se publique en una subruta.

## Ejecutar localmente

Necesitas Node.js 20 o superior:

```bash
npm ci
npm run dev
```

## Supabase

El proyecto usa Supabase para autenticación anónima, salas y datos. En Supabase activa **Allow anonymous sign-ins** en Authentication → Providers → Anonymous.

Las variables públicas de Supabase están en `.env.production`. La clave `sb_publishable_...` es una clave publicable para el navegador; nunca coloques una `service_role` o clave secreta en el frontend.

La carpeta `supabase/` y `scripts/` sirven para recrear o poblar el backend.
