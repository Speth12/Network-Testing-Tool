import { IpcMain } from 'electron';
import {
  OPCUAClient,
  ClientSession,
  ClientSubscription,
  ClientMonitoredItem,
  AttributeIds,
  BrowseDirection,
  NodeId,
  DataType,
  MessageSecurityMode,
  SecurityPolicy,
  TimestampsToReturn,
  UserTokenType,
} from 'node-opcua-client';
import { v4 as uuidv4 } from 'uuid';

interface OpcuaSession {
  id: string;
  client: OPCUAClient;
  session: ClientSession;
  subscriptions: Map<string, ClientSubscription>;
}

const sessions = new Map<string, OpcuaSession>();

export function setupOpcuaHandlers(ipcMain: IpcMain) {
  // Discover endpoints
  ipcMain.handle('opcua:discover', async (_, endpointUrl: string) => {
    const client = OPCUAClient.create({ endpointMustExist: false });

    try {
      await client.connect(endpointUrl);
      const endpoints = await client.getEndpoints();
      return endpoints.map((ep) => ({
        endpointUrl: ep.endpointUrl,
        securityMode: MessageSecurityMode[ep.securityMode],
        securityPolicy: ep.securityPolicyUri,
        serverCertificate: ep.serverCertificate?.toString('base64'),
      }));
    } finally {
      await client.disconnect();
    }
  });

  // Connect to server
  ipcMain.handle('opcua:connect', async (_, config: OpcuaConfig) => {
    const sessionId = uuidv4();

    const securityMode = config.securityMode === 'Sign'
      ? MessageSecurityMode.Sign
      : config.securityMode === 'SignAndEncrypt'
        ? MessageSecurityMode.SignAndEncrypt
        : MessageSecurityMode.None;

    const client = OPCUAClient.create({
      endpointMustExist: false,
      securityMode,
      securityPolicy: (config.securityPolicy as SecurityPolicy) || SecurityPolicy.None,
    });

    await client.connect(config.endpointUrl);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const userIdentity: any = config.username
      ? { type: UserTokenType.UserName, userName: config.username, password: config.password || '' }
      : { type: UserTokenType.Anonymous };

    const session: ClientSession = await client.createSession(userIdentity);

    sessions.set(sessionId, {
      id: sessionId,
      client,
      session,
      subscriptions: new Map(),
    });

    return {
      sessionId,
      serverInfo: {
        productName: null,
      },
    };
  });

  // Disconnect
  ipcMain.handle('opcua:disconnect', async (_, sessionId: string) => {
    const opcSession = sessions.get(sessionId);
    if (opcSession) {
      for (const sub of opcSession.subscriptions.values()) {
        await sub.terminate();
      }
      await opcSession.session.close();
      await opcSession.client.disconnect();
      sessions.delete(sessionId);
    }
  });

  // Browse nodes
  ipcMain.handle('opcua:browse', async (_, sessionId: string, nodeIdStr: string) => {
    const opcSession = getSession(sessionId);

    const nodeId = nodeIdStr ? NodeId.resolveNodeId(nodeIdStr) : NodeId.resolveNodeId('i=84'); // Root

    const browseResult = await opcSession.session.browse({
      nodeId,
      browseDirection: BrowseDirection.Forward,
      includeSubtypes: true,
      resultMask: 63,
    });

    return browseResult.references?.map((ref) => ({
      nodeId: ref.nodeId.toString(),
      browseName: ref.browseName.toString(),
      displayName: ref.displayName.text,
      nodeClass: ref.nodeClass,
      typeDefinition: ref.typeDefinition?.toString(),
    })) || [];
  });

  // Read node values
  ipcMain.handle('opcua:read', async (_, sessionId: string, nodeIds: string[]) => {
    const opcSession = getSession(sessionId);

    const nodesToRead = nodeIds.map((id) => ({
      nodeId: NodeId.resolveNodeId(id),
      attributeId: AttributeIds.Value,
    }));

    const dataValues = await opcSession.session.read(nodesToRead);

    return dataValues.map((dv, i) => ({
      nodeId: nodeIds[i],
      value: dv.value?.value,
      dataType: dv.value?.dataType !== undefined ? DataType[dv.value.dataType] : undefined,
      statusCode: dv.statusCode?.name,
      sourceTimestamp: dv.sourceTimestamp,
      serverTimestamp: dv.serverTimestamp,
    }));
  });

  // Write node value
  ipcMain.handle('opcua:write', async (_, sessionId: string, nodeId: string, value: any, dataTypeStr?: string) => {
    const opcSession = getSession(sessionId);

    // Resolve DataType: prefer explicit string, else infer from JS type
    let dataType: DataType;
    if (dataTypeStr && (DataType as any)[dataTypeStr] !== undefined) {
      dataType = (DataType as any)[dataTypeStr];
    } else if (typeof value === 'boolean') {
      dataType = DataType.Boolean;
    } else if (typeof value === 'string') {
      dataType = DataType.String;
    } else if (Number.isInteger(value)) {
      dataType = DataType.Int32;
    } else {
      dataType = DataType.Double;
    }

    const statusCode = await opcSession.session.write({
      nodeId: NodeId.resolveNodeId(nodeId),
      attributeId: AttributeIds.Value,
      value: {
        value: {
          dataType,
          value,
        },
      },
    });

    return { success: statusCode.isGood(), statusCode: statusCode.name };
  });

  // Create subscription
  ipcMain.handle('opcua:subscribe', async (event, sessionId: string, nodeIds: string[], interval: number) => {
    const opcSession = getSession(sessionId);
    const subscriptionId = uuidv4();

    const subscription = await opcSession.session.createSubscription2({
      requestedPublishingInterval: interval,
      requestedMaxKeepAliveCount: 10,
      requestedLifetimeCount: 100,
      maxNotificationsPerPublish: 100,
      publishingEnabled: true,
      priority: 10,
    });

    for (const nodeIdStr of nodeIds) {
      const monitoredItem: ClientMonitoredItem = await subscription.monitor(
        {
          nodeId: NodeId.resolveNodeId(nodeIdStr),
          attributeId: AttributeIds.Value,
        },
        {
          samplingInterval: interval,
          discardOldest: true,
          queueSize: 10,
        },
        TimestampsToReturn.Both
      );

      monitoredItem.on('changed', (dataValue) => {
        event.sender.send('opcua:data-change', {
          subscriptionId,
          nodeId: nodeIdStr,
          value: dataValue.value?.value,
          dataType: dataValue.value?.dataType !== undefined ? DataType[dataValue.value.dataType] : undefined,
          statusCode: dataValue.statusCode?.name,
          timestamp: dataValue.serverTimestamp,
        });
      });
    }

    opcSession.subscriptions.set(subscriptionId, subscription);
    return { subscriptionId };
  });

  // Unsubscribe
  ipcMain.handle('opcua:unsubscribe', async (_, sessionId: string, subscriptionId: string) => {
    const opcSession = getSession(sessionId);
    const subscription = opcSession.subscriptions.get(subscriptionId);

    if (subscription) {
      await subscription.terminate();
      opcSession.subscriptions.delete(subscriptionId);
    }
  });
}

function getSession(sessionId: string): OpcuaSession {
  const session = sessions.get(sessionId);
  if (!session) {
    throw new Error('Session not found');
  }
  return session;
}

interface OpcuaConfig {
  endpointUrl: string;
  securityMode?: 'None' | 'Sign' | 'SignAndEncrypt';
  securityPolicy?: string;
  username?: string;
  password?: string;
}
