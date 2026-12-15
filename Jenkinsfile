// Pipeline declarativo de la API de notas (CESA7000). Equivalente a .github/workflows/ci.yml; guía en PIPELINES.md.
// Agente requerido en MODO=scm: Node 24 con Corepack, Git y cliente Docker con acceso a un daemon (parámetro DOCKER).
pipeline {
  agent any

  options {
    skipDefaultCheckout()
    disableConcurrentBuilds()
    timeout(time: 20, unit: 'MINUTES')
    buildDiscarder(logRotator(numToKeepStr: '20'))
  }

  parameters {
    choice(name: 'MODO', choices: ['scm', 'instantanea-local'],
      description: 'scm: ejecución normal desde Git. instantanea-local: solo para el Jenkins aislado de pruebas (sin SCM ni Docker); omite Checkout, imagen, humo y publicación.')
    string(name: 'INSTANTANEA', defaultValue: '/entrada/notas',
      description: 'Copia del proyecto en solo lectura (solo MODO=instantanea-local).')
    booleanParam(name: 'PUBLICAR', defaultValue: false,
      description: 'Opt-in explícito: publicar en Docker Hub la imagen probada (solo rama main).')
    string(name: 'DOCKERHUB_NAMESPACE', defaultValue: '',
      description: 'Un único Docker ID (4-30 minúsculas o dígitos); la imagen será <espacio>/cesa7000-api-notas.')
    choice(name: 'CREDENCIALES_DOCKER', choices: ['jenkins-dockerhub', 'sesion-agente-local'],
      description: 'jenkins-dockerhub: credencial gestionada «dockerhub» (por defecto). sesion-agente-local: solo en un agente local dedicado y de confianza; usa la sesión ya iniciada del cliente Docker y publica únicamente en manuelcozar55/cesa7000-api-notas.')
    string(name: 'DOCKER', defaultValue: 'docker',
      description: 'Cliente Docker del agente. En WSL sin integración de Docker Desktop: docker.exe.')
  }

  environment {
    CI = 'true'
    COREPACK_ENABLE_DOWNLOAD_PROMPT = '0'
    npm_config_update_notifier = 'false'
    // BUILD_TAG (trabajo + rama + build) evita colisiones entre ramas que comparten daemon Docker.
    IMAGEN = "cesa7000-api-notas:ci-${env.BUILD_TAG.toLowerCase().replaceAll('[^a-z0-9_.-]', '-')}"
  }

  stages {
    stage('Checkout') {
      when { expression { params.MODO == 'scm' } }
      steps {
        checkout scm
      }
    }

    stage('Instantánea local') {
      when { expression { params.MODO == 'instantanea-local' } }
      steps {
        deleteDir()
        sh 'cp -a "$INSTANTANEA"/. . && ls -A'
      }
    }

    stage('Instalación') {
      steps {
        sh 'node --version && corepack pnpm --version && echo "Imagen de este build: $IMAGEN"'
        sh 'corepack pnpm install --frozen-lockfile'
      }
    }

    stage('Tests') {
      steps {
        // Incluye el umbral de cobertura de jest.config.js (coverageThreshold): por debajo, falla.
        sh 'corepack pnpm test'
      }
    }

    stage('Calidad') {
      steps {
        sh 'sh ci/calidad.sh'
      }
    }

    stage('Imagen Docker') {
      when { expression { params.MODO == 'scm' } }
      steps {
        sh '"$DOCKER" build --pull -t "$IMAGEN" .'
      }
    }

    stage('Política y humo del contenedor') {
      when { expression { params.MODO == 'scm' } }
      steps {
        sh 'sh ci/humo-contenedor.sh "$IMAGEN"'
      }
    }

    stage('Publicar en Docker Hub') {
      when {
        allOf {
          expression { params.MODO == 'scm' }
          branch 'main'
          expression { params.PUBLICAR }
          expression { params.CREDENCIALES_DOCKER == 'jenkins-dockerhub' }
        }
      }
      steps {
        withCredentials([usernamePassword(credentialsId: 'dockerhub',
            usernameVariable: 'DOCKERHUB_USER', passwordVariable: 'DOCKERHUB_TOKEN')]) {
          sh 'sh ci/publicar.sh "$IMAGEN" "$DOCKERHUB_NAMESPACE" "$(git rev-parse HEAD | cut -c1-12)"'
        }
      }
    }

    stage('Publicar en Docker Hub (sesión del agente local)') {
      when {
        allOf {
          expression { params.MODO == 'scm' }
          expression { params.PUBLICAR }
          expression { params.CREDENCIALES_DOCKER == 'sesion-agente-local' }
          // Multibranch: solo main. Job Pipeline simple (BRANCH_NAME ausente o vacío): el paso comprueba que el commit es origin/main.
          expression { env.BRANCH_NAME == null || env.BRANCH_NAME == '' || env.BRANCH_NAME == 'main' }
        }
      }
      steps {
        sh '''
          commit=$(git rev-parse HEAD)
          if [ -z "${BRANCH_NAME:-}" ]; then
            main=$(git rev-parse --verify "refs/remotes/origin/main^{commit}") || { echo "FALLO: el checkout no trajo origin/main" >&2; exit 1; }
            [ "$commit" = "$main" ] || { echo "FALLO: $commit no es origin/main ($main); no se publica" >&2; exit 1; }
            echo "OK rama: $commit es origin/main"
          fi
          # No leer ni cerrar credenciales: la única autenticación es la sesión ya iniciada del cliente.
          unset DOCKERHUB_USER DOCKERHUB_TOKEN
          PUBLICAR_SESION_AGENTE=1 sh ci/publicar.sh "$IMAGEN" "${DOCKERHUB_NAMESPACE:-manuelcozar55}" "$(printf '%s' "$commit" | cut -c1-12)"
        '''
      }
    }
  }

  post {
    always {
      archiveArtifacts artifacts: 'coverage/lcov.info', allowEmptyArchive: true
      script {
        if (params.MODO == 'scm') {
          sh '"$DOCKER" image rm "$IMAGEN" >/dev/null 2>&1 || true'
        } else {
          echo 'MODO instantanea-local: Checkout, Imagen Docker, Política y humo del contenedor y las dos fases de publicación NO se han ejecutado (omitidas, no superadas).'
        }
      }
    }
  }
}
