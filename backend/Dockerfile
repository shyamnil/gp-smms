FROM php:8.4-apache

RUN apt-get update && apt-get install -y --no-install-recommends \
    git unzip libicu-dev libzip-dev libonig-dev libpng-dev libjpeg62-turbo-dev libfreetype6-dev \
    && docker-php-ext-configure gd --with-freetype --with-jpeg \
    && docker-php-ext-install -j"$(nproc)" pdo_mysql mbstring bcmath exif pcntl gd zip intl opcache \
    && a2enmod rewrite headers \
    && sed -i 's/Listen 80/Listen 10000/' /etc/apache2/ports.conf \
    && rm -rf /var/lib/apt/lists/*

COPY --from=composer:2 /usr/bin/composer /usr/bin/composer

WORKDIR /var/www/html
COPY . /var/www/html

RUN composer install --no-dev --prefer-dist --no-interaction --optimize-autoloader \
    && chown -R www-data:www-data storage bootstrap/cache \
    && sed -i 's#DocumentRoot /var/www/html#DocumentRoot /var/www/html/public#' /etc/apache2/sites-available/000-default.conf \
    && sed -i 's#<VirtualHost \\*:80>#<VirtualHost *:10000>#' /etc/apache2/sites-available/000-default.conf \
    && printf '\\n<Directory /var/www/html/public>\\n    AllowOverride All\\n    Require all granted\\n</Directory>\\n' >> /etc/apache2/sites-available/000-default.conf

COPY docker-entrypoint-render.sh /usr/local/bin/docker-entrypoint-render
RUN chmod +x /usr/local/bin/docker-entrypoint-render

ENV PORT=10000
EXPOSE 10000

ENTRYPOINT ["docker-entrypoint-render"]
CMD ["apache2-foreground"]
