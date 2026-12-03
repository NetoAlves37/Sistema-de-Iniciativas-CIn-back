# Keycloak da HOMOLOGAÇÃO (Render, plano gratuito: 512 MB e 0,1 CPU).
# O `kc.sh build` roda aqui, uma vez, e a subida usa `start`, que no Keycloak 18 aproveita esse build. Com `start-dev`, o
# build se repetia a cada subida e levava ~7 min no plano gratuito, que desliga o serviço
# depois de 15 min sem uso.
FROM quay.io/keycloak/keycloak:18.0.0 AS build
ENV KC_DB=postgres \
    KC_HTTP_RELATIVE_PATH=/auth \
    KC_HEALTH_ENABLED=true \
    KC_METRICS_ENABLED=false
RUN /opt/keycloak/bin/kc.sh build

FROM quay.io/keycloak/keycloak:18.0.0
COPY --from=build /opt/keycloak/ /opt/keycloak/
# TLS termina no proxy do Render (proxy=edge); o container fala HTTP na 8080.
ENV KC_PROXY=edge \
    KC_HTTP_ENABLED=true \
    KC_HTTP_PORT=8080 \
    KC_HOSTNAME_STRICT=false \
    KC_HOSTNAME_STRICT_HTTPS=false \
    KC_DB_SCHEMA=keycloak \
    JAVA_OPTS="-Xms64m -Xmx300m -XX:MaxMetaspaceSize=160m -XX:+UseSerialGC -Djava.net.preferIPv4Stack=true" \
    TZ=America/Recife
EXPOSE 8080
ENTRYPOINT ["/opt/keycloak/bin/kc.sh"]
# No Keycloak 18, `start` usa o build da imagem (só refaz com --auto-build).
CMD ["start"]
