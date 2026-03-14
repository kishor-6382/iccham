# Iccham Containerized Setup

## Build the Docker Image

```sh
docker build -t iccham-app .
```

## Run the Container

```sh
docker run -d -p 80:3000 --name iccham iccham-app
```

- The app will be available at: http://localhost/
- To use a custom DNS, point your DNS to the server's public IP.
- For cloud deployment (e.g., AWS, Azure, GCP), map port 80 or 443 to 3000 in your cloud provider's settings.

## Notes
- The server serves static files and the main app from `server.js`.
- All dependencies are installed via `npm install`.
- For production, ensure you use a secure reverse proxy (e.g., Nginx) for HTTPS and DNS management.
