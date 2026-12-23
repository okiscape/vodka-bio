FROM golang:1.27-alpine AS builder
WORKDIR /app
COPY go.mod go.sum ./
RUN go mod download
COPY . .
ARG GIT_COMMIT=unknown
RUN CGO_ENABLED=0 go build -ldflags "-X okiscape/go-api/routes.GitCommit=${GIT_COMMIT}" -o /server .

FROM alpine:3.20
WORKDIR /app
RUN apk add --no-cache ca-certificates
COPY --from=builder /server /app/server
EXPOSE 5000
ENV PORT=5000
CMD ["/app/server"]