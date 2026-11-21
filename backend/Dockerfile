# Laravel API image (PHP 8.3 + Composer).
# Used by the `app` service and the `worker` service (same image, different command).
FROM php:8.3-fpm-alpine

# Build-time package mirror: some networks refuse dl-cdn.alpinelinux.org
# ("Connection refused" while fetching APKINDEX), which fails the build
# before any package is found. mirrors.edge.kernel.org is an official
# Alpine mirror with the identical layout, so only the host changes.
RUN sed -i 's|dl-cdn.alpinelinux.org|mirrors.edge.kernel.org|' /etc/apk/repositories

# System packages: git + unzip for Composer, postgresql client libs,
# and the tools the app shells out to (ClamAV talks over TCP, so no daemon here).
RUN apk add --no-cache \
        git \
        unzip \
        curl \
        postgresql-dev \
        libzip-dev \
        libpng-dev \
        oniguruma-dev \
        libxml2-dev \
    && docker-php-ext-install -j"$(nproc)" \
        pdo_pgsql \
        mbstring \
        xml \
        zip \
        bcmath \
        gd \
    && rm -rf /var/cache/apk/*

# Hardening: do not advertise the PHP version in the X-Powered-By header.
RUN echo 'expose_php = Off' > /usr/local/etc/php/conf.d/00-hardening.ini

# Composer (from the official image — no curl|sh installer).
COPY --from=composer:2 /usr/bin/composer /usr/bin/composer

WORKDIR /var/www/html

# Install PHP dependencies first (cached layer) when composer.json exists.
# In Phase 0 the skeleton ships without vendor/; `composer install` runs at
# image build time if a lock file is present, otherwise on first start.
COPY composer.json composer.lock* ./
RUN if [ -f composer.json ]; then \
        composer install --no-dev --no-scripts --no-autoloader --prefer-dist || true; \
    fi

# Application code (bind-mounted over this in compose for local development).
COPY . .

# Arabic font for PDF export (mPDF). The .ttf files are binaries, so they
# are downloaded at image build time instead of being committed to the
# repository. Local development downloads the same files once into
# backend/storage/fonts/ — see backend/README.md, "PDF export".
RUN mkdir -p storage/fonts \
    && curl -fsSL -o storage/fonts/Almarai-Regular.ttf \
        https://github.com/google/fonts/raw/main/ofl/almarai/Almarai-Regular.ttf \
    && curl -fsSL -o storage/fonts/Almarai-Bold.ttf \
        https://github.com/google/fonts/raw/main/ofl/almarai/Almarai-Bold.ttf

RUN if [ -f composer.json ]; then \
        composer dump-autoload --optimize || true; \
    fi \
    && chown -R www-data:www-data storage bootstrap/cache 2>/dev/null || true

# The app serves HTTP on :8000 (php artisan serve) so nginx can proxy /api to it.
# The worker service overrides this command with `php artisan queue:work`.
EXPOSE 8000
CMD ["php", "artisan", "serve", "--host=0.0.0.0", "--port=8000"]
