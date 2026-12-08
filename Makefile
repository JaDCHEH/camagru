.PHONY: up down logs reset env

up: .env
	docker compose up --build -d

down:
	docker compose down

logs:
	docker compose logs -f

reset:
	docker compose down -v

env: .env

.env:
	sed -e "s/^DB_PASSWORD=.*/DB_PASSWORD=$$(openssl rand -hex 16)/" \
	    .env.example > .env
	@echo "Created .env with random secrets."
