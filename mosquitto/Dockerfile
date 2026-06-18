FROM rust:1.86-alpine AS builder

RUN apk add --no-cache build-base git mosquitto-dev openssl-dev pkgconfig

WORKDIR /src
RUN git clone --depth 1 https://github.com/wiomoc/mosquitto-jwt-auth.git .
RUN sed -i 's/"dylib"/"cdylib"/g' Cargo.toml
ENV RUSTFLAGS="-C target-feature=-crt-static"
RUN cargo build --release


FROM eclipse-mosquitto:2

USER root
RUN mkdir -p /mosquitto/lib
RUN apk add --no-cache libgcc libstdc++ openssl

COPY --from=builder /src/target/release/libmosquitto_jwt_auth.so /mosquitto/lib/mosquitto_jwt_auth.so

USER mosquitto
